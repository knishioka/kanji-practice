import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { A4 } from '../constants/print';
import { getPageSize } from './layout';
import { mmToPx, pxToMm } from './units';

/**
 * oklch色をrgbに変換するヘルパー
 * html2canvasはoklchをサポートしていないため
 */
function convertOklchColors(element: HTMLElement): void {
  const allElements = element.querySelectorAll('*');
  // 罫線やなぞり書きの濃淡を保つため、ブラウザの sRGB キャンバスで色ごとに一度だけ変換する。
  const canvas = element.ownerDocument.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const converted = new Map<string, string>();

  allElements.forEach((el) => {
    if (el instanceof HTMLElement) {
      const computedStyle = window.getComputedStyle(el);
      const style = el.style;

      // 主要なカラープロパティをチェック
      ['color', 'background-color', 'border-color', 'outline-color'].forEach((prop) => {
        const value = computedStyle.getPropertyValue(prop);
        if (value.includes('oklch') && context) {
          let rgb = converted.get(value);
          if (!rgb) {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = value;
            context.fillRect(0, 0, 1, 1);
            const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
            rgb = `rgba(${r}, ${g}, ${b}, ${a / 255})`;
            converted.set(value, rgb);
          }
          style.setProperty(prop, rgb);
        }
      });
    }
  });
}

/**
 * HTML要素をPDFとして生成・ダウンロード
 * @param element - PDF化する要素（.a4-pageを含む親要素）
 * @param filename - 保存するファイル名
 */
export async function generatePDF(
  element: HTMLElement,
  filename: string,
  paper = getPageSize(),
): Promise<void> {
  const pages = element.querySelectorAll('.a4-page');

  if (pages.length === 0) {
    throw new Error('印刷可能なページが見つかりません');
  }

  const pageWidthPx = mmToPx(paper.width);
  const pageHeightPx = mmToPx(paper.height);
  const pdf = new jsPDF({
    orientation: paper.orientation,
    unit: 'px',
    format: [pageWidthPx, pageHeightPx],
    hotfixes: ['px_scaling'],
  });

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i] as HTMLElement;

    // ページをキャンバスに変換
    const canvas = await html2canvas(page, {
      scale: 2, // 高解像度
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      // A4サイズを明示的に指定
      width: pageWidthPx,
      height: pageHeightPx,
      // 印刷用のスタイルを適用
      onclone: (_clonedDoc, clonedElement) => {
        clonedElement.closest('.landscape-preview')?.classList.remove('landscape-preview');
        // oklch色を互換性のある形式に変換
        convertOklchColors(clonedElement);

        // クローンされた要素に直接スタイルを適用
        clonedElement.style.width = `${paper.width}mm`;
        clonedElement.style.height = `${paper.height}mm`;
        clonedElement.style.minHeight = `${paper.height}mm`;
        clonedElement.style.padding = `${A4.MARGIN_MM}mm`;
        clonedElement.style.margin = '0';
        clonedElement.style.boxShadow = 'none';
        clonedElement.style.boxSizing = 'border-box';
        clonedElement.style.overflow = 'hidden';
        clonedElement.style.position = 'relative';
        clonedElement.style.backgroundColor = '#ffffff';
      },
    });

    const imgData = canvas.toDataURL('image/png');

    // 2ページ目以降は新しいページを追加
    if (i > 0) {
      pdf.addPage([pageWidthPx, pageHeightPx], paper.orientation);
    }

    // キャンバスのアスペクト比を維持してPDFに追加
    const canvasAspectRatio = canvas.height / canvas.width;
    const pdfAspectRatio = pageHeightPx / pageWidthPx;

    let imgWidth = pageWidthPx;
    let imgHeight = pageHeightPx;
    let offsetX = 0;
    let offsetY = 0;

    if (canvasAspectRatio > pdfAspectRatio) {
      // キャンバスが縦長 - 幅に合わせる
      imgHeight = pageWidthPx * canvasAspectRatio;
      offsetY = (pageHeightPx - imgHeight) / 2;
    } else {
      // キャンバスが横長または同じ - 高さに合わせる
      imgWidth = pageHeightPx / canvasAspectRatio;
      offsetX = (pageWidthPx - imgWidth) / 2;
    }

    // 画像をPDFに追加
    pdf.addImage(imgData, 'PNG', offsetX, offsetY, imgWidth, imgHeight, undefined, 'FAST');
  }

  // PDFをダウンロード
  pdf.save(filename);
}

/**
 * 現在の日時からファイル名を生成
 */
export function generateFilename(prefix: string = '漢字練習'): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = now.toTimeString().slice(0, 5).replace(':', '');
  return `${prefix}_${dateStr}_${timeStr}.pdf`;
}

/**
 * レイアウト検証ユーティリティ
 */
export interface LayoutValidation {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  measurements: {
    pageWidth: number;
    pageHeight: number;
    contentWidth: number;
    contentHeight: number;
    overflow: boolean;
  };
}

export function validateLayout(element: HTMLElement, paper = getPageSize()): LayoutValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  const style = window.getComputedStyle(element);

  const pageWidthMm = pxToMm(element.offsetWidth);
  const pageHeightMm = pxToMm(element.offsetHeight);

  // A4サイズチェック
  if (Math.abs(pageWidthMm - paper.width) > 5) {
    errors.push(`幅が不正: ${pageWidthMm.toFixed(1)}mm (期待値: ${paper.width}mm)`);
  }

  if (pageHeightMm < paper.height - 5) {
    warnings.push(`高さが不足: ${pageHeightMm.toFixed(1)}mm (最小: ${paper.height}mm)`);
  }

  // オーバーフローチェック
  const hasOverflow =
    element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;

  if (hasOverflow) {
    errors.push('コンテンツがはみ出しています');
  }

  // パディングチェック
  const paddingTop = parseFloat(style.paddingTop);
  const paddingLeft = parseFloat(style.paddingLeft);
  const expectedPaddingPx = mmToPx(A4.MARGIN_MM);

  if (Math.abs(paddingTop - expectedPaddingPx) > 10) {
    warnings.push(`上パディングが不正: ${pxToMm(paddingTop).toFixed(1)}mm`);
  }

  if (Math.abs(paddingLeft - expectedPaddingPx) > 10) {
    warnings.push(`左パディングが不正: ${pxToMm(paddingLeft).toFixed(1)}mm`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    measurements: {
      pageWidth: pageWidthMm,
      pageHeight: pageHeightMm,
      contentWidth: pxToMm(element.scrollWidth - paddingLeft * 2),
      contentHeight: pxToMm(element.scrollHeight - paddingTop * 2),
      overflow: hasOverflow,
    },
  };
}
