import type { ReactNode } from 'react';
import { QUESTION_COLUMNS } from '../../constants/print';
import { getQuestionColumnWidth } from '../../utils/layout';

interface Props {
  left: ReactNode;
  right: ReactNode;
}

/** 問題を左右2列に並べ、中央に縦線を引く。 */
export function QuestionColumns({ left, right }: Props) {
  const columnStyle = { width: `${getQuestionColumnWidth(2)}mm` };
  return (
    <div className="flex">
      <div className="shrink-0" style={columnStyle} data-testid="question-column">
        {left}
      </div>
      <div
        className="shrink-0 flex justify-center"
        style={{ width: `${QUESTION_COLUMNS.GAP_MM}mm` }}
        aria-hidden="true"
      >
        <div className="border-l border-gray-300" />
      </div>
      <div className="shrink-0" style={columnStyle} data-testid="question-column">
        {right}
      </div>
    </div>
  );
}
