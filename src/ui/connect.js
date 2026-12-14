import { bindRoutes } from './routes.js';
import { render, refreshVisibleData } from './render.js';
import { openForm } from './forms.js';
import { openDetail } from './details.js';
import { restoreArchivedSubscription, renderArchive, restoreTrash } from './archive.js';
import { renderSearchResults } from './cards.js';
import { changeRecord, askDelete } from '../subscriptions/actions.js';
export function connectRoutes() {
  bindRoutes({
    render,
    refreshVisibleData,
    openForm,
    openDetail,
    restoreArchivedSubscription,
    renderArchive,
    restoreTrash,
    renderSearchResults,
    changeRecord,
    askDelete,
  });
}
