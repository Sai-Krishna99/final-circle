import { roundLabel } from '../copy';

const STEPS = [0, 1, 2, 3, 4];
const state = (step: number, round: number): string => (step < round ? ' done' : step === round ? ' now' : '');

/** Where the run is, drawn as a map's scale bar. */
export const Tracker = ({ round }: { round: number }) => (
  <div className="fc-tracker">
    {STEPS.map((step) => (
      <span key={step} className={`fc-seg${state(step, round)}`} />
    ))}
    {STEPS.map((step) => (
      <span key={step} className={step === round ? 'fc-step now' : 'fc-step'}>
        {roundLabel(step)}
      </span>
    ))}
  </div>
);
