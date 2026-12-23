msalRedirectBridge.broadcastResponseToMainFrame().catch(() => {
  document.querySelector('[role="status"]').textContent =
    'Sign-in could not be completed. Close this window and try again.';
});
