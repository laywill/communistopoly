// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { getSpaceById } from '../../data/spaces';
import { calculateTotalWealth } from '../../store/helpers/wealthCalculation';
import styles from './TaxModal.module.css';

interface TaxModalProps {
  spaceId: number;
  playerId: string;
  onClose: () => void;
}

export function TaxModal({ spaceId, playerId, onClose }: TaxModalProps) {
  const players = useGameStore((state) => state.players);
  const properties = useGameStore((state) => state.properties);
  const updatePlayer = useGameStore((state) => state.updatePlayer);
  const demotePlayer = useGameStore((state) => state.demotePlayer);
  const adjustTreasury = useGameStore((state) => state.adjustTreasury);
  const addLogEntry = useGameStore((state) => state.addLogEntry);
  const setPendingAction = useGameStore((state) => state.setPendingAction);
  const setTurnPhase = useGameStore((state) => state.setTurnPhase);

  const [showStalinAudit, setShowStalinAudit] = useState(false);
  const [playerChoice, setPlayerChoice] = useState<'percentage' | 'flat' | null>(null);
  // Set when the Bourgeois Decadence demotion executed a Red Star (#364): the
  // modal then stays open with a notice until the players move on
  const [executed, setExecuted] = useState(false);

  const space = getSpaceById(spaceId);
  const player = players.find((p) => p.id === playerId);

  if (!space || !player) {
    return null;
  }

  const isRevolutionaryContribution = spaceId === 4;
  const isBourgeoisDecadence = spaceId === 38;

  // Wealth is counted as the end screen and the game-end check count it (#347):
  // mortgaged property at its mortgage value, improvements at their value, less debt
  const playerWealth = calculateTotalWealth(player, properties);
  const isWealthiestPlayer = players
    .filter((p) => !p.isStalin && !p.isEliminated && p.id !== playerId)
    .every((p) => playerWealth >= calculateTotalWealth(p, properties));

  // Breakdown for display: wealth is rubles plus property, less debt
  const debtAmount = player.debt?.amount ?? 0;
  const propertyValue = playerWealth - player.rubles + debtAmount;

  // Debt can take wealth below zero; the breakdown shows it as it is, but a
  // contribution is never negative
  const percentageAmount = Math.floor(Math.max(0, playerWealth) * 0.15);
  const totalWealthText = playerWealth < 0 ? `-₽${String(-playerWealth)}` : `₽${String(playerWealth)}`;
  const flatAmount = 200;

  const handleRevolutionaryChoice = (choice: 'percentage' | 'flat') => {
    setPlayerChoice(choice);
    setShowStalinAudit(true);
  };

  const handleStalinAudit = (shouldAudit: boolean) => {
    if (!playerChoice) return;

    const chosenAmount = playerChoice === 'percentage' ? percentageAmount : flatAmount;
    const higherAmount = Math.max(percentageAmount, flatAmount);

    if (shouldAudit && chosenAmount < higherAmount) {
      // Player chose the lower amount - the audit makes them pay the difference plus a penalty
      const penalty = 50;
      const difference = higherAmount - chosenAmount;
      const totalPayment = chosenAmount + difference + penalty;

      // Check if player can afford it
      if (player.rubles < totalPayment) {
        setPendingAction({
          type: 'liquidation-required',
          data: {
            playerId: playerId,
            amountOwed: totalPayment,
            creditorId: 'state',
            reason: `Revolutionary Contribution with audit penalty`,
          },
        });
        return;
      }

      updatePlayer(playerId, { rubles: player.rubles - totalPayment });
      adjustTreasury(totalPayment);

      addLogEntry({
        type: 'payment',
        message: `${player.name} paid ₽${String(totalPayment)} Revolutionary Contribution (₽${String(chosenAmount)} + ₽${String(difference)} difference + ₽${String(penalty)} audit penalty)`,
        playerId,
      });
    } else {
      // No audit or player chose correctly
      // Check if player can afford it
      if (player.rubles < chosenAmount) {
        setPendingAction({
          type: 'liquidation-required',
          data: {
            playerId: playerId,
            amountOwed: chosenAmount,
            creditorId: 'state',
            reason: `Revolutionary Contribution`,
          },
        });
        return;
      }

      updatePlayer(playerId, { rubles: player.rubles - chosenAmount });
      adjustTreasury(chosenAmount);

      addLogEntry({
        type: 'payment',
        message: `${player.name} paid ₽${String(chosenAmount)} Revolutionary Contribution${shouldAudit ? ' (audited - no penalty)' : ''}`,
        playerId,
      });
    }

    setPendingAction(null);
    setTurnPhase('post-turn');
    onClose();
  };

  const handleBourgeoisDecadence = () => {
    const amount = isWealthiestPlayer ? 200 : 100;

    // Check if player can afford it
    if (player.rubles < amount) {
      setPendingAction({
        type: 'liquidation-required',
        data: {
          playerId: playerId,
          amountOwed: amount,
          creditorId: 'state',
          reason: `Bourgeois Decadence Tax`,
        },
      });
      return;
    }

    updatePlayer(playerId, { rubles: player.rubles - amount });
    adjustTreasury(amount);

    if (isWealthiestPlayer) {
      demotePlayer(playerId);
      addLogEntry({
        type: 'payment',
        message: `${player.name} paid ₽${String(amount)} Bourgeois Decadence Tax as the wealthiest comrade - demoted for capitalist tendencies!`,
        playerId,
      });

      // A Red Star demoted to Proletariat is executed on the spot. Read the
      // store afresh: `player` is from before the demotion.
      const afterDemotion = useGameStore.getState().players.find((p) => p.id === playerId);
      if (afterDemotion?.isEliminated) {
        setExecuted(true);
        return;
      }
    } else {
      addLogEntry({
        type: 'payment',
        message: `${player.name} paid ₽${String(amount)} Bourgeois Decadence Tax`,
        playerId,
      });
    }

    finishTurn();
  };

  const finishTurn = () => {
    setPendingAction(null);
    setTurnPhase('post-turn');
    onClose();
  };

  return (
    <div className={styles.overlay} /* No backdrop dismissal: closing unresolved would strand the turn */>
      <div className={styles.modal} onClick={(e) => { e.stopPropagation(); }}>
        <div className={styles.header}>
          <span className={styles.icon}>📋</span>
          <h2 className={styles.title}>{space.name}</h2>
          <span className={styles.icon}>📋</span>
        </div>

        <div className={styles.content}>
          {isRevolutionaryContribution && (
            <>
              <div className={styles.taxInfo}>
                <p className={styles.description}>
                  All comrades must contribute to the Revolution!
                  Choose your contribution method:
                </p>
              </div>

              <div className={styles.wealthCalculation}>
                <h4 className={styles.calcTitle}>Your Total Wealth:</h4>
                <div className={styles.wealthBreakdown}>
                  <div className={styles.wealthItem}>
                    <span>Rubles on hand:</span>
                    <span>₽{player.rubles}</span>
                  </div>
                  <div className={styles.wealthItem}>
                    <span>Property values:</span>
                    <span>₽{propertyValue}</span>
                  </div>
                  {debtAmount > 0 && (
                    <div className={styles.wealthItem}>
                      <span>Debt owed:</span>
                      <span>-₽{debtAmount}</span>
                    </div>
                  )}
                  <div className={styles.wealthDivider}></div>
                  <div className={styles.wealthTotal}>
                    <span>Total Wealth:</span>
                    <span>{totalWealthText}</span>
                  </div>
                </div>
              </div>

              {!showStalinAudit && (
                <div className={styles.choices}>
                  <button
                    className={styles.choiceButton}
                    onClick={() => { handleRevolutionaryChoice('percentage'); }}
                  >
                    <div className={styles.choiceTitle}>15% of Total Wealth</div>
                    <div className={styles.choiceAmount}>₽{percentageAmount}</div>
                  </button>

                  <div className={styles.orDivider}>OR</div>

                  <button
                    className={styles.choiceButton}
                    onClick={() => { handleRevolutionaryChoice('flat'); }}
                  >
                    <div className={styles.choiceTitle}>Flat Rate</div>
                    <div className={styles.choiceAmount}>₽{flatAmount}</div>
                  </button>
                </div>
              )}

              {showStalinAudit && (
                <div className={styles.auditSection}>
                  <div className={styles.choiceConfirm}>
                    <strong>Choice Made:</strong> {playerChoice === 'percentage' ? `15% (₽${String(percentageAmount)})` : `Flat Rate (₽${String(flatAmount)})`}
                  </div>

                  <div className={styles.stalinDecision}>
                    <h4 className={styles.auditTitle}>⚖ STALIN&apos;S AUDIT DECISION ⚖</h4>
                    <p className={styles.auditDescription}>
                      Stalin may audit this contribution. If the player chose the lower amount,
                      they must pay the difference plus a ₽50 penalty!
                    </p>

                    <div className={styles.auditButtons}>
                      <button
                        className={styles.noAuditButton}
                        onClick={() => { handleStalinAudit(false); }}
                      >
                        NO AUDIT - Accept Payment
                      </button>
                      <button
                        className={styles.auditButton}
                        onClick={() => { handleStalinAudit(true); }}
                      >
                        AUDIT - Verify Contribution
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {isBourgeoisDecadence && !executed && (
            <>
              <div className={styles.taxInfo}>
                <p className={styles.description}>
                  The State frowns upon excessive wealth accumulation!
                </p>
              </div>

              {isWealthiestPlayer && (
                <div className={styles.wealthiestWarning}>
                  <strong>⚠ YOU ARE THE WEALTHIEST COMRADE!</strong>
                  <p>
                    Such capitalist tendencies cannot be tolerated!
                    You must pay ₽200 AND lose one rank as punishment.
                  </p>
                </div>
              )}

              <div className={styles.taxDue}>
                <span className={styles.taxLabel}>Tax Due:</span>
                <span className={styles.taxValue}>₽{isWealthiestPlayer ? 200 : 100}</span>
              </div>

              <div className={styles.playerBalance}>
                <span className={styles.balanceLabel}>Your Balance:</span>
                <span className={styles.balanceValue}>₽{player.rubles}</span>
              </div>

              <button
                className={styles.payButton}
                onClick={handleBourgeoisDecadence}
              >
                PAY TAX{isWealthiestPlayer ? ' & ACCEPT DEMOTION' : ''}
              </button>
            </>
          )}

          {isBourgeoisDecadence && executed && (
            <>
              <div className={styles.executionNotice} role="alert">
                ☠ {player.name}&apos;s Red Star has fallen to Proletariat: executed and out of the game!
              </div>

              <button className={styles.payButton} onClick={finishTurn}>
                CONTINUE
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
