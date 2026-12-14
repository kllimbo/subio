const initialData = () => ({
  formModelVersion: 2,
  currency: 'RUB',
  theme: 'system',
  language: 'system',
  rate: null,
  eurRate: null,
  rateDate: null,
  rateSourceAt: null,
  rateFetchedAt: null,
  rateManual: false,
  addPosition: 'right',
  showPeriod: true,
  showComment: false,
  showIcons: true,
  notificationsEnabled: true,
  privatePush: false,
  dismissedRemindersDate: null,
  navTransparency: 20,
  filter: 'all',
  sortAsc: true,
  subscriptions: [],
  trash: [],
  customCatalog: [],
});

// Snapshot is the compatibility boundary for the existing database and JSON files.
// Views, request state and device credentials never enter account data.
const model = {
  get snapshot() {
    return { ...this.preferences, ...this.user, ...this.device, ...this.rates };
  },
  set snapshot(value) {
    const {
      subscriptions,
      customCatalog,
      trash,
      notificationsEnabled,
      privatePush,
      pushRevision,
      dismissedRemindersDate,
      rate,
      eurRate,
      rateDate,
      rateManual,
      rateMode,
      rateSourceAt,
      rateFetchedAt,
      ...preferences
    } = value;
    this.user = { subscriptions, customCatalog, trash };
    this.device = { notificationsEnabled, privatePush, dismissedRemindersDate };
    if (pushRevision !== undefined) this.device.pushRevision = pushRevision;
    this.rates = {
      rate,
      eurRate,
      rateDate,
      rateManual,
      rateMode: rateMode ?? (rateManual ? 'manual' : 'auto'),
      rateSourceAt,
      rateFetchedAt,
    };
    this.preferences = preferences;
  },
};
model.snapshot = initialData();
const screenState = {
  tab: 'main',
  query: '',
  currentId: null,
  archiveQuery: '',
  trashOpen: false,
  formReturnId: null,
  formReturnTab: 'main',
  formDirty: false,
  openRow: null,
};
const syncStatus = {
  pendingWarning: false,
  pushReminderSyncError: false,
  pushReminderScheduledCount: null,
  pushPartial: false,
};
const persistence = {
  ready: false,
  writing: Promise.resolve(),
  refreshQueued: false,
  writeCount: 0,
  storageBlocked: false,
  recovered: false,
  lastGood: null,
};
export { model, syncStatus, persistence, initialData, screenState };
