// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { useGameStore } from '../../store/gameStore';
import './WelcomeScreen.css';

interface WelcomeScreenProps {
  onShowRules: () => void;
}

export default function WelcomeScreen({ onShowRules }: WelcomeScreenProps) {
  const { setGamePhase } = useGameStore();
  // A saved game is one with players that has not finished. WelcomeScreen is
  // only shown in the 'welcome' phase, so the phase cannot be part of this test.
  const savedGame = useGameStore((state) => state.players.length > 0 && state.gameEndCondition === null);

  const handleNewGame = () => {
    // Starting again overwrites the save at once, so check before discarding it
    if (savedGame && !window.confirm('Start a new game? The saved game will be lost.')) return;
    useGameStore.getState().startNewGame();
  };

  const handleContinueGame = () => {
    setGamePhase('playing');
  };

  return (
    <div className="welcome-screen">
      <div className="welcome-container">
        <div className="welcome-header">
          <span className="hammer-sickle-symbol">☭</span>
          <span className="welcome-title">COMMUNISTOPOLY</span>
          <span className="hammer-sickle-symbol">☭</span>
        </div>

        <p className="welcome-subtitle">
          &quot;All players are equal, but some players are more equal than others.&quot;
        </p>

        <div className="welcome-buttons">
          <button
            className="welcome-btn welcome-btn-primary"
            onClick={handleNewGame}
          >
            NEW GAME
          </button>

          <button
            className="welcome-btn welcome-btn-secondary"
            onClick={handleContinueGame}
            disabled={!savedGame}
          >
            CONTINUE GAME
          </button>

          <button
            className="welcome-btn welcome-btn-secondary"
            onClick={onShowRules}
          >
            HOW TO PLAY
          </button>
        </div>

        <div className="welcome-footer">
          Glory to the Motherland. Glory to Stalin.
        </div>
      </div>
    </div>
  );
}
