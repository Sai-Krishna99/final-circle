import { SIZE, cellLabel, distance, type Cell } from '../../shared/engine/grid';
import type { BoardView } from '../../shared/view';

type BoardProps = {
  board: BoardView;
  selected: Cell | null;
  onSelect: (cell: Cell) => void;
};

const COLUMNS = 'ABCDEFG'.split('');

/** The island: gear on the ground, crates, how many players stand where, and where the player may go. */
export const Board = ({ board, selected, onSelect }: BoardProps) => {
  const legal = new Set(board.legal);
  const moving = board.round > 0 && !board.finished && board.you.standing;
  return (
    <div className="grid grid-cols-[14px_repeat(7,minmax(0,1fr))] gap-[3px] select-none">
      <span />
      {COLUMNS.map((letter) => (
        <span key={letter} className="text-center text-[10px] text-slate-500">
          {letter}
        </span>
      ))}
      {board.squares.map((square) => {
        const cell = square.cell;
        const crateNow = board.crates.find((crate) => crate.cell === cell && crate.round === board.round);
        const crateNext = board.crates.find((crate) => crate.cell === cell && crate.round === board.round + 1);
        const gone = distance(cell, board.lastSquare) > board.zone;
        const isYou = board.you.position === cell;
        const canPick = legal.has(cell);
        const stronger = square.strongestOther !== null && square.strongestOther > board.you.gear;
        const tone = selected === cell
          ? 'bg-orange-300 dark:bg-orange-700 ring-2 ring-orange-500'
          : gone
            ? 'bg-purple-300/50 dark:bg-purple-950/60 opacity-60'
            : 'bg-slate-200 dark:bg-slate-700';
        return [
          cell % SIZE === 0 ? (
            <span key={`row-${cell}`} className="flex items-center justify-center text-[10px] text-slate-500">
              {cell / SIZE + 1}
            </span>
          ) : null,
          <button
            key={cell}
            type="button"
            disabled={!canPick}
            aria-label={cellLabel(cell)}
            onClick={() => onSelect(cell)}
            className={`relative aspect-square min-w-0 rounded-[3px] text-[10px] leading-none ${tone} ${canPick && moving ? 'ring-1 ring-orange-400' : ''} ${isYou ? 'outline outline-2 outline-orange-500' : ''} ${canPick ? 'cursor-pointer' : 'cursor-default'}`}
          >
            {cell === board.lastSquare ? <span className="absolute inset-[14%] rounded-full border border-dashed border-slate-500" /> : null}
            {square.ground > 0 ? <span className="absolute left-[3px] top-[2px] font-semibold text-amber-700 dark:text-amber-300">{square.ground}</span> : null}
            {crateNow ? (
              <span className="absolute right-[2px] top-[2px] rounded-[2px] border border-amber-600 bg-amber-100 px-[2px] font-bold text-amber-800 dark:bg-amber-900 dark:text-amber-200">+{crateNow.gear}</span>
            ) : crateNext ? (
              <span className="absolute right-[2px] top-[2px] rounded-[2px] border border-dashed border-amber-600 px-[2px] text-amber-700 dark:text-amber-300">+{crateNext.gear}</span>
            ) : null}
            {square.players > 0 ? (
              <span className="absolute inset-0 m-auto flex h-[46%] w-[46%] items-center justify-center rounded-full bg-slate-800 text-[11px] font-semibold text-white dark:bg-slate-200 dark:text-slate-900">
                {square.players}
              </span>
            ) : null}
            {square.strongestOther !== null ? (
              <span className={`absolute bottom-[1px] right-[2px] ${stronger ? 'font-bold text-purple-700 dark:text-purple-300' : 'text-slate-500 dark:text-slate-400'}`}>▲{square.strongestOther}</span>
            ) : null}
            {isYou ? <span className="absolute bottom-[1px] left-[2px] text-[8px] font-bold text-orange-600 dark:text-orange-400">YOU</span> : null}
          </button>,
        ];
      })}
    </div>
  );
};
