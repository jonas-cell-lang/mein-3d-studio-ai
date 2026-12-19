(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOHistory = api;
})(globalThis, function () {
  function createHistory(options) {
    const config = options || {};
    const captureState = config.captureState;
    const restoreState = config.restoreState;
    const disposeState = config.disposeState;
    const limit = Number.isInteger(config.limit) && config.limit > 0 ? config.limit : 40;

    if (typeof captureState !== 'function' ||
        typeof restoreState !== 'function' ||
        typeof disposeState !== 'function') {
      throw new Error('SILMO-Verlauf benötigt captureState, restoreState und disposeState.');
    }

    const undoStack = [];
    const redoStack = [];
    let applying = false;
    let disposed = false;

    // Freigabefehler dürfen Undo/Redo nicht in einen halbfertigen Zustand bringen.
    // Jeder Snapshot wird weiterhin versucht freizugeben; der Verlauf bleibt bedienbar.
    function safeDispose(snapshot) {
      try { disposeState(snapshot); } catch (_) { /* Ressourcenfreigabe ist Best Effort. */ }
    }

    function clearStack(stack) {
      while (stack.length) safeDispose(stack.pop());
    }

    function record() {
      if (disposed || applying) return false;
      const snapshot = captureState();
      undoStack.push(snapshot);
      if (undoStack.length > limit) safeDispose(undoStack.shift());
      clearStack(redoStack);
      return true;
    }

    function apply(fromStack, toStack) {
      if (disposed || applying || !fromStack.length) return false;
      const currentSnapshot = captureState();
      const targetSnapshot = fromStack.pop();
      applying = true;
      try {
        restoreState(targetSnapshot);
      } catch (error) {
        fromStack.push(targetSnapshot);
        try {
          restoreState(currentSnapshot);
          safeDispose(currentSnapshot);
        } catch (recoveryError) {
          toStack.push(currentSnapshot);
          throw new AggregateError(
            [error, recoveryError],
            'Wiederherstellung des Verlaufs und Rückkehr zum vorherigen Zustand sind fehlgeschlagen.'
          );
        }
        throw error;
      } finally {
        applying = false;
      }
      toStack.push(currentSnapshot);
      safeDispose(targetSnapshot);
      return true;
    }

    function undo() {
      return apply(undoStack, redoStack);
    }

    function redo() {
      return apply(redoStack, undoStack);
    }

    function clear() {
      if (applying) return;
      clearStack(undoStack);
      clearStack(redoStack);
    }

    function dispose() {
      if (disposed || applying) return;
      clear();
      disposed = true;
    }

    function getStats() {
      return Object.freeze({
        undoCount: undoStack.length,
        redoCount: redoStack.length,
        limit,
        disposed
      });
    }

    function getDebugState() {
      return Object.freeze({
        undoSnapshotSizes: undoStack.map(snapshot => Array.isArray(snapshot) ? snapshot.length : null),
        redoSnapshotSizes: redoStack.map(snapshot => Array.isArray(snapshot) ? snapshot.length : null)
      });
    }

    return Object.freeze({ record, undo, redo, clear, dispose, getStats, getDebugState });
  }

  return Object.freeze({ createHistory });
});
