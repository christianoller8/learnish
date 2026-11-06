import { ListeningBody } from '../../listening/ListeningBody.jsx';
import { ClozeBody } from './ClozeBody.jsx';
import { GappedBody } from './GappedBody.jsx';
import { ItemsBody } from './ItemsBody.jsx';
import { ReadingBody } from './ReadingBody.jsx';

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
    case 'rue.p5':
    case 'rue.p7':
      return <ReadingBody ctx={ctx} />;
    case 'rue.p6':
      return <GappedBody ctx={ctx} />;
    case 'listening.p1':
    case 'listening.p2':
    case 'listening.p3':
    case 'listening.p4':
      return <ListeningBody ctx={ctx} />;
    default:
      return null;
  }
}
