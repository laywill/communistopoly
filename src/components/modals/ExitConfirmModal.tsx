// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import styles from './ExitConfirmModal.module.css';

interface ExitConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  /** Ends the game and shows final standings. Omit to hide the option. */
  onEndGame?: () => void;
}

const ExitConfirmModal = ({ isOpen, onClose, onConfirm, onEndGame }: ExitConfirmModalProps) => {
  if (!isOpen) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => { e.stopPropagation(); }}>
        <div className={styles.header}>
          <div className={styles.icon}>☭</div>
          <h2>THE PARTY CONGRESS</h2>
        </div>

        <div className={styles.content}>
          {onEndGame && (
            <p className={styles.question}>
              Has the table agreed the Five-Year Plan is complete? End the game to count the scores.
            </p>
          )}
          <p className={styles.warning}>Abandoning the game loses all progress, Comrade.</p>
        </div>

        <div className={styles.footer}>
          <button className={styles.cancelButton} onClick={onClose}>
            CONTINUE PLAYING
          </button>
          {onEndGame && (
            <button className={styles.cancelButton} onClick={onEndGame}>
              END GAME &amp; COUNT SCORES
            </button>
          )}
          <button className={styles.confirmButton} onClick={onConfirm}>
            ABANDON GAME
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExitConfirmModal;
