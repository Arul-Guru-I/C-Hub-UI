import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import './Arena.css';
import QuestionText from '../ui/QuestionText';

// Helper to partition a 2d6 sum into two die faces (1-6)
const get2d6Values = (sum: number): [number, number] => {
  if (sum < 2 || sum > 12) return [1, 1];
  for (let d1 = 1; d1 <= 6; d1++) {
    const d2 = sum - d1;
    if (d2 >= 1 && d2 <= 6) {
      return [d1, d2];
    }
  }
  return [1, 1];
};

// SVG Component to render a standard 6-sided die
const DiceFace = ({ value, size = 90 }: { value: number, size?: number }) => {
  const dots: { [key: number]: [number, number][] } = {
    1: [[50, 50]],
    2: [[25, 25], [75, 75]],
    3: [[25, 25], [50, 50], [75, 75]],
    4: [[25, 25], [25, 75], [75, 25], [75, 75]],
    5: [[25, 25], [25, 75], [50, 50], [75, 25], [75, 75]],
    6: [[25, 25], [25, 50], [25, 75], [75, 25], [75, 50], [75, 75]]
  };

  const faceDots = dots[value] || [];

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.5))', display: 'block' }}>
      {/* Die Shape */}
      <rect 
        x="5" y="5" width="90" height="90" rx="18" 
        fill="url(#diceGrad)" 
        stroke="rgba(255,255,255,0.2)" 
        strokeWidth="2.5" 
      />
      {/* 3D Inner Bevel Glow */}
      <rect 
        x="9" y="9" width="82" height="82" rx="14" 
        fill="none" 
        stroke="rgba(255,255,255,0.4)" 
        strokeWidth="1.5" 
      />
      {/* Dots */}
      {faceDots.map(([cx, cy], i) => (
        <circle 
          key={i} cx={cx} cy={cy} r="9" 
          fill="#0f172a" 
          stroke="rgba(255,255,255,0.8)" 
          strokeWidth="2"
        />
      ))}
      <defs>
        <linearGradient id="diceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="30%" stopColor="#f4f4f5" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
    </svg>
  );
};

// SVG Component to render a 12-sided die
const D12Face = ({ value, size = 100 }: { value: number, size?: number }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.5))', display: 'block' }}>
      {/* Pentagonal Outer Face */}
      <polygon 
        points="50,5 93,36 77,88 23,88 7,36" 
        fill="url(#d12Grad)" 
        stroke="rgba(255,255,255,0.25)" 
        strokeWidth="2.5" 
      />
      {/* Facet Lines for 3D look */}
      <polygon points="50,5 50,32 23,40 7,36" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.1)" strokeWidth="0.75" />
      <polygon points="50,5 50,32 77,40 93,36" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.1)" strokeWidth="0.75" />
      <polygon points="77,40 50,32 50,70 77,88" fill="rgba(0,0,0,0.2)" stroke="rgba(255,255,255,0.1)" strokeWidth="0.75" />
      <polygon points="23,40 50,32 50,70 23,88" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.1)" strokeWidth="0.75" />
      {/* Center Value */}
      <text 
        x="50%" y="57%" 
        textAnchor="middle" 
        dominantBaseline="middle" 
        fill="#facc15" 
        fontSize="24" 
        fontWeight="900"
        fontFamily="'Outfit', sans-serif"
        style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.9))' }}
      >
        {value}
      </text>
      <defs>
        <linearGradient id="d12Grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="50%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
      </defs>
    </svg>
  );
};

// Dice Visualization Wrapper Component
const DiceVisualization = ({ roll, type, animate }: { roll: number | '?', type: string, animate: boolean }) => {
  const val = roll === '?' ? 1 : Number(roll);

  // Keyframes for realistic tumbling (rotation + translation + scale offsets)
  const tumble1 = {
    rotate: animate ? [0, 140, 280, 45, 190, 90, 360] : 0,
    x: animate ? [0, -20, 10, -25, 15, -10, 0] : 0,
    y: animate ? [0, -35, 10, -45, 15, -20, 0] : 0,
    scale: animate ? [1, 1.15, 0.9, 1.1, 0.95, 1.05, 1] : 1
  };

  const tumble2 = {
    rotate: animate ? [0, -160, -80, -340, -110, -250, -360] : 0,
    x: animate ? [0, 25, -15, 20, -12, 10, 0] : 0,
    y: animate ? [0, -30, 12, -40, 10, -22, 0] : 0,
    scale: animate ? [1, 1.1, 0.95, 1.15, 0.9, 1.05, 1] : 1
  };

  const transitionSettings = {
    duration: 0.6,
    ease: "easeInOut",
    repeat: animate ? Infinity : 0
  };

  if (type === '2d6') {
    const [d1, d2] = get2d6Values(val);
    return (
      <div style={{ display: 'flex', gap: '24px', justifyContent: 'center', margin: '20px 0' }}>
        <motion.div
          animate={tumble1}
          transition={transitionSettings}
        >
          <DiceFace value={d1} />
        </motion.div>
        <motion.div
          animate={tumble2}
          transition={transitionSettings}
        >
          <DiceFace value={d2} />
        </motion.div>
      </div>
    );
  } else if (type === '1d12') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', margin: '20px 0' }}>
        <motion.div
          animate={tumble1}
          transition={transitionSettings}
        >
          <D12Face value={val} />
        </motion.div>
      </div>
    );
  } else {
    // 1d6
    return (
      <div style={{ display: 'flex', justifyContent: 'center', margin: '20px 0' }}>
        <motion.div
          animate={tumble1}
          transition={transitionSettings}
        >
          <DiceFace value={val} />
        </motion.div>
      </div>
    );
  }
};

export default function ArenaBoard({ gameState, user, sendEvent, lastEventPayload, answerResult }: any) {
  const activePlayer = gameState.players[gameState.current_turn_index];
  const isMyTurn = activePlayer?.user_id === (user?.email || user?.name);
  const isTrainer = user?.role === 'trainer' && user?.email === gameState.trainer_id;

  const myState = gameState.players.find((p: any) => p.user_id === (user?.email || user?.name));

  const [rollingDice, setRollingDice] = useState<{ roll: number, roller: string } | null>(null);
  const [displayRoll, setDisplayRoll] = useState<number | '?'>('?');
  const [isRolling, setIsRolling] = useState(false);
  const [hiddenOptionIndices, setHiddenOptionIndices] = useState<number[]>([]);
  const [congratsInfo, setCongratsInfo] = useState<{ show: boolean, playerEmail: string, powerup: string } | null>(null);

  useEffect(() => {
    if (lastEventPayload?.event === 'DICE_ROLLED') {
      const active = gameState.players[gameState.current_turn_index];
      setRollingDice({ roll: lastEventPayload.roll, roller: active?.email || 'Someone' });
      setIsRolling(true);
      
      const maxRoll = gameState.dice_type === '1d12' || gameState.dice_type === '2d6' ? 12 : 6;
      
      const interval = setInterval(() => {
        setDisplayRoll(Math.floor(Math.random() * maxRoll) + 1);
      }, 100);

      const t1 = setTimeout(() => {
        clearInterval(interval);
        setDisplayRoll(lastEventPayload.roll);
        setIsRolling(false);
      }, 1500);

      const t2 = setTimeout(() => {
        setRollingDice(null);
      }, 3300);

      return () => {
        clearInterval(interval);
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [lastEventPayload, gameState.dice_type, gameState.players, gameState.current_turn_index]);

  useEffect(() => {
    if (gameState?.active_question && activePlayer?.active_powerup === '50/50') {
      const correctIdx = gameState.active_question.correct_index;
      const incorrectIndices: number[] = [];
      gameState.active_question.options.forEach((_: any, idx: number) => {
        if (idx !== correctIdx) {
          incorrectIndices.push(idx);
        }
      });
      setHiddenOptionIndices(incorrectIndices.slice(0, 2));
    } else {
      setHiddenOptionIndices([]);
    }
  }, [gameState?.active_question, activePlayer?.active_powerup]);

  useEffect(() => {
    if (lastEventPayload?.event === 'POWERUP_GRANTED') {
      const email = lastEventPayload.player_email || 'A player';
      const powerup = lastEventPayload.powerup || 'Superpower';
      setCongratsInfo({ show: true, playerEmail: email, powerup });

      const timer = setTimeout(() => {
        setCongratsInfo(null);
      }, 4500);

      return () => clearTimeout(timer);
    }
  }, [lastEventPayload]);

  return (
    <div style={{ padding: '20px' }}>
      
      {/* Congrats Overlay */}
      <AnimatePresence>
        {congratsInfo?.show && (
          <div className="arena-congrats-overlay">
            <motion.div 
              initial={{ scale: 0.5, y: -50, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.5, y: 50, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              className="arena-congrats-card"
            >
              <span style={{ fontSize: '3.5rem', display: 'block', marginBottom: '8px' }}>🎉</span>
              <h2 style={{ color: '#facc15', fontSize: '1.8rem', fontWeight: 'bold', marginBottom: '8px', fontFamily: "'Outfit', sans-serif" }}>Trainer Approved!</h2>
              <p style={{ color: '#e2e8f0', fontSize: '1.1rem', lineHeight: '1.5', margin: '0 0 16px 0' }}>
                Congratulations to <strong style={{ color: '#60a5fa' }}>{congratsInfo.playerEmail}</strong>!
              </p>
              <div className="arena-congrats-badge-container">
                <span style={{ fontSize: '0.9rem', color: '#a1a1aa', display: 'block', marginBottom: '6px' }}>Granted Superpower:</span>
                <span className={`arena-powerup-badge badge-${congratsInfo.powerup.toLowerCase().replace('/', '')}`}>
                  ⚡ {congratsInfo.powerup}
                </span>
              </div>
              <button className="arena-congrats-close-btn" onClick={() => setCongratsInfo(null)}>Dismiss</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="arena-main-layout">
        
        {/* Board and Turn Panel */}
        <div className="arena-board-container">
          {/* Header */}
          <div className="arena-board-header">
            <div>
              <h2 style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#bfdbfe' }}>Pop Quiz Arena</h2>
              <p style={{ color: '#a1a1aa', fontSize: '0.9rem' }}>{(gameState.topics || []).join(', ')} | {gameState.board_size} Tiles</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ color: '#a1a1aa', fontSize: '1.1rem' }}>Current Turn:</p>
              <p style={{ fontSize: '1.4rem', fontWeight: 'bold', color: '#facc15' }}>{activePlayer?.email}</p>
            </div>
          </div>

          {/* Board Grid */}
          <div className="arena-board-grid">
            {Array.from({ length: gameState.board_size }).map((_, i) => {
              const playersHere = gameState.players.filter((p:any) => p.position === i);
              const isPowerup = gameState.powerup_tiles.includes(i);
              
              const ratio = i / gameState.board_size;
              let zoneClass = '';
              if(i > 0) {
                if (ratio <= 0.3) zoneClass = 'arena-zone-green';
                else if (ratio <= 0.7) zoneClass = 'arena-zone-yellow';
                else zoneClass = 'arena-zone-red';
              }
              if (isPowerup) zoneClass = 'arena-tile-powerup';

              // Winding serpentine path layout (left-to-right, then right-to-left snaking downwards)
              const cols = 10;
              const row = Math.floor(i / cols);
              const col = i % cols;
              const displayCol = (row % 2 === 0) ? col : (cols - 1 - col);
              const displayRow = row + 1;

              return (
                <div 
                  key={i} 
                  className={`arena-tile ${zoneClass}`}
                  style={{
                    gridRow: displayRow,
                    gridColumn: displayCol + 1
                  }}
                >
                  <span className="arena-tile-number">{i}</span>
                  {isPowerup && <span style={{ fontSize: '2rem', opacity: 0.8 }} title="Powerup Tile">⭐</span>}
                  {i === 0 && <span style={{ fontSize: '0.7rem', color: '#a1a1aa', textTransform: 'uppercase', letterSpacing: '2px', fontWeight: 'bold' }}>Start</span>}
                  {i === gameState.board_size - 1 && <span style={{ fontSize: '0.7rem', color: '#eab308', textTransform: 'uppercase', letterSpacing: '2px', fontWeight: 'bold' }}>Finish</span>}
                  
                  <div className="arena-tokens">
                    {playersHere.map((p:any) => (
                      <motion.div 
                        key={p.user_id} 
                        layout 
                        transition={{ type: "spring", stiffness: 300, damping: 25 }}
                        className="arena-token" 
                        title={p.email}
                      >
                        {p.marker || "🔹"}
                      </motion.div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Controls */}
          <div className="arena-controls" style={{ position: 'relative' }}>
            
            {rollingDice && (
              <div className="arena-rolling-overlay">
                <div style={{ marginBottom: '16px' }}>
                  <DiceVisualization 
                    roll={displayRoll} 
                    type={gameState.dice_type} 
                    animate={isRolling} 
                  />
                </div>
                <h3 style={{ fontSize: '2.5rem', color: '#fff', fontWeight: 'bold', textShadow: '0 4px 8px rgba(0,0,0,0.5)' }}>
                  {rollingDice.roller.split('@')[0]} {isRolling ? "is shaking the cup..." : "rolled a"} <span style={{ color: isRolling ? '#facc15' : '#4ade80', fontSize: '3.5rem', display: 'inline-block', width: '60px', textAlign: 'center', fontWeight: '900' }}>{displayRoll}</span>{isRolling ? "" : "!"}
                </h3>
              </div>
            )}

            {gameState.winner ? (
              <div style={{ textAlign: 'center' }}>
                <h3 style={{ fontSize: '3rem', color: '#facc15', fontWeight: 'bold', marginBottom: '8px' }}>🎉 GAME OVER! 🎉</h3>
                <p style={{ fontSize: '1.5rem', color: '#fff' }}>{gameState.winner} reached the end!</p>
              </div>
            ) : gameState.active_question ? (
              <div style={{ width: '100%', maxWidth: '900px' }}>
                <QuestionText className="arena-question-title" text={gameState.active_question.question} />
                
                {/* Active Superpower Indicator */}
                {activePlayer?.active_powerup && (
                  <div className="arena-active-powerup-indicator">
                    🔥 Active Powerup: <strong>{activePlayer.active_powerup}</strong> is active for this question!
                  </div>
                )}

                {/* Use Superpower Activation Panel */}
                {isMyTurn && myState?.superpowers && myState.superpowers.length > 0 && !activePlayer?.active_powerup && !answerResult && (
                  <div className="arena-use-powerups-panel">
                    <p className="arena-powerup-heading">💡 Use a Superpower to help you answer:</p>
                    <div className="arena-powerup-buttons">
                      {myState.superpowers.map((power: string, pIdx: number) => (
                        <button
                          key={pIdx}
                          onClick={() => sendEvent('USE_SUPERPOWER', { powerup: power })}
                          className={`arena-powerup-use-btn powerup-${power.toLowerCase().replace('/', '')}`}
                        >
                          ⚡ {power}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Hint Box (if Hint powerup is active) */}
                {activePlayer?.active_powerup === 'Hint' && gameState.active_question.explanation && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="arena-hint-box"
                  >
                    💡 <strong>Hint:</strong> {gameState.active_question.explanation.split('.')[0]}.
                  </motion.div>
                )}

                <div className="arena-options-grid">
                  {gameState.active_question.options.map((opt:string, idx:number) => {
                    const isHidden = hiddenOptionIndices.includes(idx);
                    
                    let btnStyle: React.CSSProperties = {};
                    if (answerResult && idx === answerResult.correct_index) {
                      btnStyle = { background: 'rgba(34, 197, 94, 0.2)', border: '1px solid #4ade80', color: '#4ade80' };
                    } else if (answerResult) {
                      btnStyle = { opacity: 0.5 };
                    } else if (isHidden) {
                      btnStyle = { opacity: 0.15, cursor: 'not-allowed', textDecoration: 'line-through', border: '1px dashed rgba(255,255,255,0.1)' };
                    }
                    
                    return (
                      <button 
                        key={idx}
                        onClick={() => isMyTurn && !answerResult && !isHidden && sendEvent('SUBMIT_ANSWER', { selected_index: idx })}
                        disabled={!isMyTurn || !!answerResult || isHidden}
                        className="arena-option-btn"
                        style={btnStyle}
                      >
                        {opt}
                        {answerResult && idx === answerResult.correct_index && <span style={{marginLeft: '8px'}}>✓</span>}
                      </button>
                    );
                  })}
                </div>
                
                {answerResult && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ marginTop: '24px', padding: '20px', background: answerResult.correct ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)', border: answerResult.correct ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '12px', textAlign: 'left' }}
                  >
                    <h4 style={{ color: answerResult.correct ? '#4ade80' : '#f87171', fontWeight: 'bold', marginBottom: '8px', fontSize: '1.1rem' }}>
                      {answerResult.correct ? "✅ Correct!" : `❌ Incorrect! (-${answerResult.penalty} tiles)`}
                    </h4>
                    <p style={{ color: '#e2e8f0', lineHeight: 1.5 }}>
                      <strong style={{ color: '#94a3b8' }}>Explanation:</strong> {answerResult.explanation}
                    </p>
                  </motion.div>
                )}

                {!isMyTurn && !answerResult && <p style={{ textAlign: 'center', marginTop: '24px', color: '#a1a1aa' }}>Waiting for {activePlayer?.email} to answer...</p>}
              </div>
            ) : gameState.pending_action ? (
              <div style={{ textAlign: 'center' }}>
                <h3 style={{ fontSize: '2.5rem', color: '#facc15', fontWeight: 'bold', marginBottom: '16px' }}>🌟 Action Challenge! 🌟</h3>
                <p style={{ fontSize: '1.5rem', marginBottom: '32px', background: 'rgba(0,0,0,0.4)', padding: '16px 48px', borderRadius: '50px', border: '1px solid #ca8a04', display: 'inline-block' }}>{gameState.pending_action.action}</p>
                {isTrainer ? (
                  <div>
                    <button onClick={() => sendEvent('TRAINER_APPROVE_ACTION')} className="arena-btn" style={{ background: 'linear-gradient(135deg, #22c55e, #16a34a)', padding: '16px 40px', display: 'inline-block', width: 'auto' }}>
                      Approve Performance
                    </button>
                  </div>
                ) : (
                  <p style={{ color: '#a1a1aa', fontStyle: 'italic', marginTop: '8px', animation: 'pulse 2s infinite' }}>Waiting for Trainer approval...</p>
                )}
              </div>
            ) : isMyTurn ? (
              <button onClick={() => sendEvent('ROLL_DICE')} className="arena-roll-btn">
                🎲 ROLL DICE
              </button>
            ) : (
              <p style={{ fontSize: '1.5rem', color: '#71717a', fontStyle: 'italic', animation: 'pulse 2s infinite' }}>
                Waiting for {activePlayer?.email} to roll the dice...
              </p>
            )}
          </div>
        </div>

        {/* Sidebar: Leaderboard & Superpowers */}
        <div className="arena-sidebar">
          <h3 className="arena-sidebar-title">Players & Powers</h3>
          <div className="arena-sidebar-content">
            {gameState.players.map((p: any, idx: number) => {
              const isActive = gameState.current_turn_index === idx;
              const isMe = p.user_id === (user?.email || user?.name);
              
              return (
                <div key={p.user_id} className={`arena-sidebar-player-card ${isActive ? 'active' : ''} ${isMe ? 'is-me' : ''}`}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="arena-sidebar-avatar">{p.marker || "🔹"}</span>
                      <div style={{ overflow: 'hidden' }}>
                        <p className="arena-sidebar-player-name" title={p.email}>
                          {p.email.split('@')[0]} {isMe && <span className="me-badge">(You)</span>}
                        </p>
                        <p className="arena-sidebar-player-position">Tile {p.position} / {gameState.board_size}</p>
                      </div>
                    </div>
                    {isActive && <span className="arena-sidebar-turn-dot">Turn</span>}
                  </div>
                  
                  {p.active_powerup && (
                    <div className="arena-sidebar-active-power">
                      🔥 Active: {p.active_powerup}
                    </div>
                  )}
                  
                  <div className="arena-sidebar-powerups">
                    {p.superpowers && p.superpowers.length > 0 ? (
                      p.superpowers.map((power: string, pIdx: number) => (
                        <span key={pIdx} className={`arena-powerup-badge badge-${power.toLowerCase().replace('/', '')}`}>
                          ⚡ {power}
                        </span>
                      ))
                    ) : (
                      <span className="arena-sidebar-no-powerups">No superpowers</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
