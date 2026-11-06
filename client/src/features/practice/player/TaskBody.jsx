import { ClozeBody } from './ClozeBody.jsx';
import { ItemsBody } from './ItemsBody.jsx';

/**
 * Picks the renderer of a task type. Used by the practice player, the error review and the mock exam.
 * @param {{ ctx: import('./bodyContext.js').BodyContext }} props
 */
export function TaskBody({ ctx }) {
  switch (ctx.task.type) {
    case 'rue.p1':
    case 'rue.p2':
    case 'rue.p3':
      return <ClozeBody ctx={ctx} />;
    case 'rue.p4':
    case 'drill':
      return <ItemsBody ctx={ctx} />;
    default:
      return null;
  }
}
