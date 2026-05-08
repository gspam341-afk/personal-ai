/**
 * Custom Modal Component
 * Vanilla JS modal for creating projects and knowledge bases
 */

// Modal state
let activeModal = null;
let modalOverlay = null;

/**
 * Open a text input modal
 * @param {Object} options - Modal options
 * @param {string} options.title - Modal title
 * @param {string} options.label - Label for input
 * @param {string} options.placeholder - Input placeholder
 * @param {string} options.confirmText - Confirm button text
 * @param {string} options.cancelText - Cancel button text
 * @param {Function} options.onConfirm - Callback when confirmed (receives text)
 * @param {Function} options.onCancel - Callback when cancelled
 * @param {string} [options.initialValue] - Initial input value
 */
function openTextModal({
  title,
  label,
  placeholder = "",
  confirmText = "Opret",
  cancelText = "Annuller",
  onConfirm,
  onCancel,
  initialValue = ""
}) {
  // Close any existing modal
  closeModal();

  // Create overlay
  modalOverlay = document.createElement("div");
  modalOverlay.className = "modal-overlay";
  modalOverlay.onclick = (e) => {
    if (e.target === modalOverlay) {
      closeModal();
      if (onCancel) onCancel();
    }
  };

  // Create modal
  const modal = document.createElement("div");
  modal.className = "modal";

  // Header
  const header = document.createElement("div");
  header.className = "modal-header";
  header.textContent = title;

  // Error message container
  const errorDiv = document.createElement("div");
  errorDiv.className = "modal-error";
  errorDiv.style.display = "none";

  // Input container
  const inputContainer = document.createElement("div");
  inputContainer.className = "modal-input-container";

  if (label) {
    const labelEl = document.createElement("label");
    labelEl.className = "modal-label";
    labelEl.textContent = label;
    inputContainer.appendChild(labelEl);
  }

  const input = document.createElement("input");
  input.type = "text";
  input.className = "modal-input";
  input.placeholder = placeholder;
  input.value = initialValue;

  // Store reference for validation
  activeModal = { input, errorDiv, onConfirm, onCancel };

  inputContainer.appendChild(input);

  // Actions
  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.className = "modal-btn cancel";
  cancelBtn.textContent = cancelText;
  cancelBtn.onclick = () => {
    closeModal();
    if (onCancel) onCancel();
  };

  const confirmBtn = document.createElement("button");
  confirmBtn.className = "modal-btn confirm";
  confirmBtn.textContent = confirmText;
  confirmBtn.onclick = () => {
    const value = input.value.trim();
    if (!value) {
      errorDiv.textContent = "Du skal angive et navn.";
      errorDiv.style.display = "block";
      input.focus();
      return;
    }
    closeModal();
    if (onConfirm) onConfirm(value);
  };

  actions.appendChild(cancelBtn);
  actions.appendChild(confirmBtn);

  // Assemble modal
  modal.appendChild(header);
  modal.appendChild(errorDiv);
  modal.appendChild(inputContainer);
  modal.appendChild(actions);

  modalOverlay.appendChild(modal);
  document.body.appendChild(modalOverlay);

  // Focus input after animation
  setTimeout(() => {
    input.focus();
    if (initialValue) {
      input.select();
    }
  }, 50);

  // Handle keyboard events
  document.addEventListener("keydown", handleModalKeydown);
}

/**
 * Open a confirmation modal
 * @param {Object} options - Modal options
 * @param {string} options.title - Modal title
 * @param {string} options.message - Confirmation message
 * @param {string} options.confirmText - Confirm button text
 * @param {string} options.cancelText - Cancel button text
 * @param {Function} options.onConfirm - Callback when confirmed
 * @param {Function} options.onCancel - Callback when cancelled
 */
function openConfirmModal({
  title,
  message,
  confirmText = "Slet",
  cancelText = "Annuller",
  onConfirm,
  onCancel,
  isDanger = false
}) {
  // Close any existing modal
  closeModal();

  // Create overlay
  modalOverlay = document.createElement("div");
  modalOverlay.className = "modal-overlay";
  modalOverlay.onclick = (e) => {
    if (e.target === modalOverlay) {
      closeModal();
      if (onCancel) onCancel();
    }
  };

  // Create modal
  const modal = document.createElement("div");
  modal.className = "modal";

  // Header
  const header = document.createElement("div");
  header.className = "modal-header";
  header.textContent = title;

  // Message
  const messageEl = document.createElement("div");
  messageEl.className = "modal-message";
  messageEl.textContent = message;

  // Actions
  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.className = "modal-btn cancel";
  cancelBtn.textContent = cancelText;
  cancelBtn.onclick = () => {
    closeModal();
    if (onCancel) onCancel();
  };

  const confirmBtn = document.createElement("button");
  confirmBtn.className = `modal-btn confirm ${isDanger ? 'danger' : ''}`;
  confirmBtn.textContent = confirmText;
  confirmBtn.onclick = () => {
    closeModal();
    if (onConfirm) onConfirm();
  };

  actions.appendChild(cancelBtn);
  actions.appendChild(confirmBtn);

  // Assemble modal
  modal.appendChild(header);
  modal.appendChild(messageEl);
  modal.appendChild(actions);

  modalOverlay.appendChild(modal);
  document.body.appendChild(modalOverlay);

  // Handle keyboard events
  document.addEventListener("keydown", handleModalKeydown);
}

/**
 * Close active modal
 */
function closeModal() {
  if (modalOverlay) {
    modalOverlay.remove();
    modalOverlay = null;
    activeModal = null;
  }
  document.removeEventListener("keydown", handleModalKeydown);
}

/**
 * Handle keyboard events for modal
 */
function handleModalKeydown(e) {
  if (!activeModal) return;

  if (e.key === "Escape") {
    e.preventDefault();
    closeModal();
    if (activeModal.onCancel) activeModal.onCancel();
  } else if (e.key === "Enter") {
    e.preventDefault();
    // Trigger confirm
    const { input, errorDiv, onConfirm } = activeModal;
    const value = input.value.trim();
    if (!value) {
      errorDiv.textContent = "Du skal angive et navn.";
      errorDiv.style.display = "block";
      input.focus();
      return;
    }
    closeModal();
    if (onConfirm) onConfirm(value);
  }
}

// Export functions
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { openTextModal, openConfirmModal, closeModal };
}
