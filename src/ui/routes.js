// Bound once by the entry point before the UI becomes interactive.
export let render,
  refreshVisibleData,
  openForm,
  openDetail,
  restoreArchivedSubscription,
  renderArchive,
  restoreTrash,
  renderSearchResults,
  changeRecord,
  askDelete;
export function bindRoutes(handlers) {
  ({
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
  } = handlers);
}
