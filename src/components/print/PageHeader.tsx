import type { PrintMode } from '../../types';

interface Props {
  vertical?: boolean;
  title: string;
  mode: PrintMode;
  date: string;
  isFirstPage: boolean;
  showNameField: boolean;
  showDateField: boolean;
  nameLabel: string;
  dateLabel: string;
}

const modeDescriptions: Record<PrintMode, string> = {
  reading: '（　）の中のことばを、ひらがなで書きましょう',
  writing: '□に入る漢字を、右のマスに書きましょう',
  strokeCount: '漢字の画数を答えましょう',
  strokeOrder: '書き順を見て漢字を練習しましょう',
  strokeSteps: '一画ずつ書き順をたどってから、なぞって書きましょう',
  sentenceWriting: '□に、上のよみの漢字を書きましょう',
  strokeQuiz: '太い線は何画目か、字は全部で何画かを書きましょう',
  confusable: 'まちがっている字を見つけて、左の□にその字、右の□に正しい字を書きましょう',
  sentence: '文を書き写しましょう',
  homophone: '同じ読みの漢字を使い分けましょう',
  radical: '漢字の部首を答えましょう',
  okurigana: '送りがなだけを書きましょう。あまったマスは空けます',
  antonym: '対義語・類義語を書き、右のマスで練習しましょう',
  readingWriting: '漢字の読み方と書き方を練習しましょう',
  miniTest: '漢検風ミニテスト',
};

const verticalDescriptions: Partial<Record<PrintMode, string>> = {
  reading: 'ながい わくに、ことばの よみを ひらがなで かきましょう',
  writing: '□に入る漢字を、下のマスに書きましょう',
  sentenceWriting: '□に、右のよみの漢字を書きましょう',
  confusable: '左の2つのマスに、上から順にまちがった字と正しい字を書きましょう',
  antonym: '対義語・類義語を書き、下のマスで練習しましょう',
  readingWriting: '右の長いわくによみを書き、左のマスで漢字を練習しましょう',
  sentence: '右の文を、左のマスに書き写しましょう',
};

export function PageHeader({
  vertical = false,
  title,
  mode,
  date,
  isFirstPage,
  showNameField,
  showDateField,
  nameLabel,
  dateLabel,
}: Props) {
  if (isFirstPage) {
    const hasHeaderFields = showDateField || showNameField;
    const compact = mode === 'miniTest' || vertical;

    return (
      <div className="flex justify-between items-start mb-4 border-b pb-3">
        <div className={compact ? 'min-w-0' : undefined}>
          <h1 className={`text-xl font-bold${compact ? ' line-clamp-2 break-all' : ''}`}>
            {title}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {(vertical && verticalDescriptions[mode]) || modeDescriptions[mode]}
          </p>
        </div>
        {hasHeaderFields && (
          <div className={`text-right text-sm${compact ? ' max-w-48 shrink-0 truncate' : ''}`}>
            {showDateField && (
              <div className="text-gray-500">
                {dateLabel && <span className="text-xs text-gray-400 mr-2">{dateLabel}</span>}
                <span>{date}</span>
              </div>
            )}
            {showNameField && (
              <div
                className={`mt-2 border-b border-gray-400 text-left ${compact ? 'w-48 truncate' : 'w-32'}`}
              >
                {nameLabel && (
                  <span className="text-xs text-gray-400 relative -top-1">{nameLabel}</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex justify-between items-center mb-3 text-sm text-gray-500">
      <span className={vertical ? 'truncate' : undefined}>{title}</span>
      <span className={vertical ? 'shrink-0' : undefined}>{date}</span>
    </div>
  );
}
