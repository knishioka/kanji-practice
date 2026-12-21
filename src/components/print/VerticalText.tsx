import { VERTICAL_LAYOUT } from '../../constants/print';
import { fitVerticalText } from '../../utils/layout';

// html2canvas は writing-mode を反映しないため、印刷とPDFで同じ字枠を使う。
export function VerticalGlyph({ char }: { char: string }) {
  const rotate = 'ー「」『』（）【】〈〉…'.includes(char);
  const punctuation = '。、，．'.includes(char);
  const small = 'っゃゅょぁぃぅぇぉッャュョァィゥェォ'.includes(char);
  return (
    <span
      className="block relative text-center leading-none w-[1em] h-[1em]"
      style={{
        transform: rotate ? 'rotate(90deg)' : undefined,
        left: punctuation ? '0.55em' : small ? '0.08em' : undefined,
        top: punctuation ? '-0.55em' : small ? '-0.08em' : undefined,
      }}
    >
      {char}
    </span>
  );
}

interface TextProps {
  text: string;
  size: number;
  maxLength?: number;
}

export function VerticalText({ text, size, maxLength = Infinity }: TextProps) {
  return (
    <span
      className="block font-textbook shrink-0"
      style={{ fontSize: `${fitVerticalText(text, size, maxLength)}mm` }}
    >
      {Array.from(text, (char, i) => (
        <VerticalGlyph key={i} char={char} />
      ))}
    </span>
  );
}

/** 語の右側に読みを添え、語と読みをそれぞれ欄の中央にそろえる。 */
export function VerticalWord({
  text,
  reading,
  size,
  rubySize,
  length,
}: Pick<TextProps, 'text' | 'size'> & {
  reading?: string;
  rubySize?: number;
  length: number;
}) {
  const maxLength = length - VERTICAL_LAYOUT.SAFETY_MM;
  return (
    <div
      className="flex flex-row-reverse items-center justify-center shrink-0"
      style={{ height: `${length}mm` }}
    >
      {reading && rubySize && <VerticalText text={reading} size={rubySize} maxLength={maxLength} />}
      <VerticalText text={text} size={size} maxLength={maxLength} />
    </div>
  );
}
