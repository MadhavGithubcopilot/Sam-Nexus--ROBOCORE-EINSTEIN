import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { SamAction } from '../shared/schemas';

export type SamVisualState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'orchestrating';

interface SamCharacterProps {
  state: SamVisualState;
  action?: SamAction;
  actionNote?: string;
  audioLevel?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  onClick?: () => void;
  ariaLabel?: string;
}

const STATE_LABEL: Record<SamVisualState, string> = {
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Reasoning',
  speaking: 'Speaking',
  orchestrating: 'Orchestrating',
};

const ACTION_LABEL: Record<SamAction, string> = {
  calm: 'Attentive',
  greeting: 'Waving',
  nodding: 'Agreeing',
  analyzing: 'Scanning',
  excited: 'Energized',
  thinking: 'Deep Thought',
  presenting: 'Explaining',
};

interface PoseKeyframes {
  torsoY: number | number[];
  torsoRotate: number | number[];
  headY: number | number[];
  headRotate: number | number[];
  leftShoulder: number | number[];
  leftElbow: number | number[];
  leftWrist: number | number[];
  rightShoulder: number | number[];
  rightElbow: number | number[];
  rightWrist: number | number[];
  duration: number;
}

function resolveRobotChoreography(
  state: SamVisualState,
  action: SamAction,
  audioLevel: number,
): PoseKeyframes {
  const boost = state === 'speaking' ? Math.round(Math.min(18, audioLevel * 22)) : 0;

  if (action === 'greeting') {
    return {
      torsoY: [0, -4, 0],
      torsoRotate: [-2.5, 2.5, -2.5],
      headY: [0, -2, 0],
      headRotate: [-6, 4, -6],
      leftShoulder: [10, 20, 10],
      leftElbow: [20, 32, 20],
      leftWrist: [-8, 12, -8],
      rightShoulder: [-114, -102, -118, -104, -114],
      rightElbow: [-24, -40, -20, -40, -24],
      rightWrist: [-30, 30, -30, 30, -30],
      duration: 1.25,
    };
  }

  if (action === 'excited') {
    return {
      torsoY: [0, -6 - boost * 0.15, 0, -5, 0],
      torsoRotate: [-3, 3, -2.5, 2.5, -3],
      headY: [0, -4, 0],
      headRotate: [-5, 5, -5],
      leftShoulder: [38, 76 + boost * 0.4, 46, 70, 38],
      leftElbow: [40, 24, 54, 24, 40],
      leftWrist: [-18, 22, -14, 20, -18],
      rightShoulder: [-38, -(76 + boost * 0.4), -46, -70, -38],
      rightElbow: [-40, -24, -54, -24, -40],
      rightWrist: [18, -22, 14, -20, 18],
      duration: 0.9,
    };
  }

  if (state === 'speaking') {
    if (action === 'presenting') {
      return {
        torsoY: [0, -3, 1, -2, 0],
        torsoRotate: [-2.5, 2.5, 0, -2.5, -2.5],
        headY: [0, -2, 1, -2, 0],
        headRotate: [-4, 4, -2, 5, -4],
        leftShoulder: [24, 48 + boost * 0.5, 30, 44, 24],
        leftElbow: [34, 16, 46 + boost * 0.4, 20, 34],
        leftWrist: [-20, 18, -12, 20, -20],
        rightShoulder: [-26, -(48 + boost * 0.5), -32, -44, -26],
        rightElbow: [-36, -18, -(48 + boost * 0.4), -22, -36],
        rightWrist: [20, -18, 12, -20, 20],
        duration: 1.05,
      };
    }

    return {
      torsoY: [0, -3.5, 1, -2.5, 0],
      torsoRotate: [-2.5, 3, -2, 2.5, -2.5],
      headY: [0, -2, 2, -1, 0],
      headRotate: [-5, 6, -3, 5, -5],
      leftShoulder: [12, 34 + boost * 0.6, 16, 42 + boost * 0.5, 12],
      leftElbow: [24, 56 + boost * 0.4, 28, 50, 24],
      leftWrist: [-16, 24, -10, 22, -16],
      rightShoulder: [-14, -(40 + boost * 0.6), -18, -(32 + boost * 0.5), -14],
      rightElbow: [-28, -(60 + boost * 0.4), -32, -52, -28],
      rightWrist: [18, -24, 12, -26, 18],
      duration: 0.98,
    };
  }

  if (action === 'thinking' || state === 'thinking') {
    return {
      torsoY: [0, -2, 0],
      torsoRotate: [-2, 0, -2],
      headY: [1, 3, 1],
      headRotate: [-7, -3, -7],
      leftShoulder: [8, 13, 8],
      leftElbow: [-18, -12, -18],
      leftWrist: [6, 10, 6],
      rightShoulder: [-18, -22, -18],
      rightElbow: [-96, -88, -96],
      rightWrist: [-16, -8, -16],
      duration: 2.1,
    };
  }

  if (action === 'analyzing' || state === 'orchestrating') {
    return {
      torsoY: [0, -2, 0],
      torsoRotate: [0, 2.5, 0],
      headY: [0, 2, 0],
      headRotate: [-6, 6, -6],
      leftShoulder: [28, 36, 28],
      leftElbow: [64, 74, 64],
      leftWrist: [-18, 12, -18],
      rightShoulder: [-22, -32, -22],
      rightElbow: [-54, -66, -54],
      rightWrist: [14, -10, 14],
      duration: 1.6,
    };
  }

  if (action === 'nodding') {
    return {
      torsoY: [0, 2.5, 0, 2.5, 0],
      torsoRotate: 0,
      headY: [0, 7, 0, 7, 0],
      headRotate: [0, 2.5, 0, 2.5, 0],
      leftShoulder: [10, 16, 10],
      leftElbow: [20, 32, 20],
      leftWrist: [-8, 10, -8],
      rightShoulder: [-24, -38, -24],
      rightElbow: [-66, -80, -66],
      rightWrist: [-16, 14, -16],
      duration: 1.15,
    };
  }

  if (action === 'presenting') {
    return {
      torsoY: [0, -3, 0],
      torsoRotate: [-1.5, 1.5, -1.5],
      headY: [0, -1, 0],
      headRotate: [-3, 3, -3],
      leftShoulder: [30, 44, 30],
      leftElbow: [34, 22, 34],
      leftWrist: [-16, 14, -16],
      rightShoulder: [-30, -44, -30],
      rightElbow: [-34, -22, -34],
      rightWrist: [16, -14, 16],
      duration: 1.7,
    };
  }

  if (state === 'listening') {
    return {
      torsoY: [0, -2, 0],
      torsoRotate: [-1, 1, -1],
      headY: [2, 0, 2],
      headRotate: [-5, -2, -5],
      leftShoulder: [14, 20, 14],
      leftElbow: [28, 38, 28],
      leftWrist: [-8, 8, -8],
      rightShoulder: [-14, -20, -14],
      rightElbow: [-28, -38, -28],
      rightWrist: [8, -8, 8],
      duration: 1.9,
    };
  }

  // Alive idle breathing & subtle readiness
  return {
    torsoY: [0, -2.5, 0],
    torsoRotate: [-0.8, 0.8, -0.8],
    headY: [0, -1.5, 0],
    headRotate: [-2, 2, -2],
    leftShoulder: [7, 13, 7],
    leftElbow: [16, 24, 16],
    leftWrist: [-4, 6, -4],
    rightShoulder: [-7, -13, -7],
    rightElbow: [-16, -24, -16],
    rightWrist: [4, -6, 4],
    duration: 3.1,
  };
}

export const SamCharacter: React.FC<SamCharacterProps> = ({
  state,
  action = 'calm',
  actionNote,
  audioLevel = 0,
  size = 'md',
  onClick,
  ariaLabel = 'SAM NEXUS Humanoid Robot',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isCompactBadge = size === 'sm';

  const dimensions =
    size === 'sm'
      ? 'w-14 h-14'
      : size === 'lg'
        ? 'w-60 h-56 sm:w-68 sm:h-64'
        : size === 'xl'
          ? 'w-72 h-68 sm:w-80 sm:h-76'
          : 'w-52 h-48 sm:w-56 sm:h-52';

  const coreColor =
    action === 'excited'
      ? '#38BDF8'
      : action === 'analyzing'
        ? '#06B6D4'
        : state === 'listening'
          ? '#22D3EE'
          : state === 'speaking'
            ? '#38BDF8'
            : state === 'orchestrating'
              ? '#60A5FA'
              : '#0EA5E9';

  const eyeHeight =
    action === 'excited' || action === 'greeting'
      ? 10.5
      : action === 'analyzing'
        ? 5.5
        : 8;

  const browTilt =
    action === 'analyzing' || action === 'thinking'
      ? 8
      : action === 'excited' || action === 'greeting'
        ? -7
        : 0;

  const choreo = resolveRobotChoreography(state, action, audioLevel);
  const transitionCfg = {
    repeat: Infinity,
    duration: choreo.duration,
    ease: 'easeInOut' as const,
  };

  if (isCompactBadge) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`relative ${dimensions} rounded-xl bg-[#091224] border border-cyan-500/35 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer overflow-hidden shrink-0`}
      >
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="sam-sm-head" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#091122" />
            </linearGradient>
          </defs>
          <path
            d="M 16 96 C 18 78 30 74 50 74 C 70 74 82 78 84 96 Z"
            fill="#111C33"
            stroke="#2563EB"
            strokeWidth="1.5"
          />
          <circle cx="50" cy="86" r="5" fill={coreColor} opacity="0.9" />
          <rect x="17" y="34" width="5" height="22" rx="2" fill="#22D3EE" opacity="0.85" />
          <rect x="78" y="34" width="5" height="22" rx="2" fill="#22D3EE" opacity="0.85" />
          <path
            d="M 24 44 Q 24 14 50 14 Q 76 14 76 44 L 72 64 Q 50 72 28 64 Z"
            fill="url(#sam-sm-head)"
            stroke="rgba(56,189,248,0.6)"
            strokeWidth="2"
          />
          <rect x="29" y="30" width="42" height="22" rx="7" fill="#030712" stroke="#22D3EE" strokeWidth="1" />
          <motion.rect
            x="35"
            y="37"
            width="10"
            height="6"
            rx="2.5"
            fill="#38BDF8"
            animate={prefersReducedMotion ? {} : { scaleY: [1, 1, 0.15, 1] }}
            transition={{ repeat: Infinity, repeatDelay: 3.4, duration: 0.25 }}
            style={{ transformOrigin: '40px 40px' }}
          />
          <motion.rect
            x="55"
            y="37"
            width="10"
            height="6"
            rx="2.5"
            fill="#38BDF8"
            animate={prefersReducedMotion ? {} : { scaleY: [1, 1, 0.15, 1] }}
            transition={{ repeat: Infinity, repeatDelay: 3.4, duration: 0.25 }}
            style={{ transformOrigin: '60px 40px' }}
          />
          <motion.rect
            x="38"
            y="57"
            width="24"
            height="3"
            rx="1.5"
            fill={coreColor}
            animate={
              prefersReducedMotion
                ? {}
                : state === 'speaking'
                  ? { scaleX: [0.6, 1.15, 0.7] }
                  : { opacity: [0.5, 1, 0.5] }
            }
            transition={{ repeat: Infinity, duration: 0.45 }}
            style={{ transformOrigin: '50px 58.5px' }}
          />
        </svg>
      </button>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`relative ${dimensions} rounded-2xl flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer group`}
      >
        <motion.div
          animate={
            prefersReducedMotion
              ? {}
              : {
                  scale:
                    state === 'speaking' || state === 'listening'
                      ? 1 + Math.min(0.24, audioLevel * 0.38)
                      : [0.96, 1.04, 0.96],
                  opacity: state === 'idle' && action === 'calm' ? 0.36 : 0.78,
                }
          }
          transition={
            state === 'speaking' || state === 'listening'
              ? { duration: 0.1 }
              : { repeat: Infinity, duration: 2.8, ease: 'easeInOut' }
          }
          className="absolute inset-3 rounded-full blur-2xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${coreColor}55 0%, rgba(37,99,235,0.22) 55%, transparent 78%)`,
          }}
        />

        <svg
          viewBox="0 0 280 260"
          className="relative z-10 w-full h-full overflow-visible pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sam-chassis-metal" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="52%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#070D19" />
            </linearGradient>
            <linearGradient id="sam-limb-metal" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#27354D" />
              <stop offset="100%" stopColor="#0D1628" />
            </linearGradient>
            <linearGradient id="sam-cyan-accent" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <radialGradient id="sam-reactor-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="45%" stopColor={coreColor} />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.1" />
            </radialGradient>
          </defs>

          <motion.circle
            cx="140"
            cy="118"
            r="96"
            fill="none"
            stroke="rgba(34,211,238,0.18)"
            strokeWidth="1.2"
            strokeDasharray="16 10 4 10"
            animate={prefersReducedMotion ? {} : { rotate: 360 }}
            transition={{
              repeat: Infinity,
              duration: state === 'thinking' || state === 'orchestrating' ? 7 : 24,
              ease: 'linear',
            }}
            style={{ transformOrigin: '140px 118px' }}
          />

          <motion.g
            animate={
              prefersReducedMotion
                ? {}
                : {
                    y: choreo.torsoY,
                    rotate: choreo.torsoRotate,
                  }
            }
            transition={transitionCfg}
            style={{ transformOrigin: '140px 210px' }}
          >
            {/* Waist & Lower Torso */}
            <path
              d="M 110 194 L 170 194 L 162 238 L 118 238 Z"
              fill="#0A1222"
              stroke="rgba(37,99,235,0.45)"
              strokeWidth="1.6"
            />
            <line x1="120" y1="208" x2="160" y2="208" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="1.5" />
            <line x1="122" y1="220" x2="158" y2="220" stroke="#22D3EE" strokeOpacity="0.25" strokeWidth="1.5" />

            {/* Main Torso Armor */}
            <path
              d="M 90 116 L 190 116 L 178 196 Q 140 206 102 196 Z"
              fill="url(#sam-chassis-metal)"
              stroke="rgba(56,189,248,0.48)"
              strokeWidth="2"
            />
            <path
              d="M 102 126 L 122 146 L 122 184"
              fill="none"
              stroke="rgba(34,211,238,0.32)"
              strokeWidth="1.5"
            />
            <path
              d="M 178 126 L 158 146 L 158 184"
              fill="none"
              stroke="rgba(34,211,238,0.32)"
              strokeWidth="1.5"
            />

            {/* Chest Arc Nexus Reactor Core */}
            <circle
              cx="140"
              cy="154"
              r="18"
              fill="#040914"
              stroke="url(#sam-cyan-accent)"
              strokeWidth="2.2"
            />
            <motion.circle
              cx="140"
              cy="154"
              r="11"
              fill="url(#sam-reactor-glow)"
              animate={
                prefersReducedMotion
                  ? {}
                  : state === 'speaking' || state === 'listening'
                    ? { scale: [0.95, 1.15 + audioLevel * 0.28, 0.95] }
                    : { scale: [0.92, 1.06, 0.92] }
              }
              transition={
                state === 'speaking'
                  ? { repeat: Infinity, duration: 0.4, ease: 'easeInOut' }
                  : { repeat: Infinity, duration: 2.2, ease: 'easeInOut' }
              }
              style={{ transformOrigin: '140px 154px' }}
            />

            {/* LEFT ARM */}
            <motion.g
              animate={prefersReducedMotion ? {} : { rotate: choreo.leftShoulder }}
              transition={transitionCfg}
              style={{ transformOrigin: '88px 124px' }}
            >
              <circle
                cx="88"
                cy="124"
                r="14"
                fill="url(#sam-chassis-metal)"
                stroke="#38BDF8"
                strokeWidth="2"
              />
              <circle cx="88" cy="124" r="5" fill={coreColor} opacity="0.85" />
              <path
                d="M 79 133 L 94 136 L 80 168 L 65 164 Z"
                fill="url(#sam-limb-metal)"
                stroke="rgba(56,189,248,0.45)"
                strokeWidth="1.6"
              />

              <motion.g
                animate={prefersReducedMotion ? {} : { rotate: choreo.leftElbow }}
                transition={transitionCfg}
                style={{ transformOrigin: '72px 166px' }}
              >
                <circle cx="72" cy="166" r="8" fill="#0B1324" stroke="#22D3EE" strokeWidth="1.8" />
                <path
                  d="M 65 170 L 79 172 L 69 206 L 56 202 Z"
                  fill="url(#sam-limb-metal)"
                  stroke="rgba(56,189,248,0.5)"
                  strokeWidth="1.6"
                />
                <line x1="69" y1="176" x2="64" y2="198" stroke="#22D3EE" strokeWidth="1.4" strokeOpacity="0.65" />

                <motion.g
                  animate={prefersReducedMotion ? {} : { rotate: choreo.leftWrist }}
                  transition={transitionCfg}
                  style={{ transformOrigin: '62px 204px' }}
                >
                  <circle cx="62" cy="204" r="5.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
                  <rect
                    x="53"
                    y="207"
                    width="18"
                    height="15"
                    rx="4"
                    fill="#182640"
                    stroke="#38BDF8"
                    strokeWidth="1.4"
                  />
                  <circle cx="62" cy="214" r="3" fill={coreColor} opacity="0.9" />
                  <rect
                    x="70"
                    y="207"
                    width="5"
                    height="11"
                    rx="2.5"
                    transform="rotate(-22 72 209)"
                    fill="#1E293B"
                    stroke="#22D3EE"
                    strokeWidth="1.1"
                  />
                  {[53.5, 58, 62.5, 67].map((fx, i) => (
                    <motion.g
                      key={fx}
                      animate={
                        prefersReducedMotion
                          ? {}
                          : state === 'speaking' || action === 'greeting' || action === 'excited'
                            ? { rotate: [-6 + i * 2, 9 - i * 2, -6 + i * 2] }
                            : { rotate: 0 }
                      }
                      transition={{ repeat: Infinity, duration: 0.65 + i * 0.08, ease: 'easeInOut' }}
                      style={{ transformOrigin: `${fx + 1.8}px 222px` }}
                    >
                      <rect
                        x={fx}
                        y="222"
                        width="3.6"
                        height={i === 1 || i === 2 ? 13 : 11}
                        rx="1.8"
                        fill="#1E293B"
                        stroke="#38BDF8"
                        strokeWidth="1"
                      />
                      <circle cx={fx + 1.8} cy={i === 1 || i === 2 ? 233 : 231} r="1.1" fill="#22D3EE" />
                    </motion.g>
                  ))}
                </motion.g>
              </motion.g>
            </motion.g>

            {/* RIGHT ARM */}
            <motion.g
              animate={prefersReducedMotion ? {} : { rotate: choreo.rightShoulder }}
              transition={transitionCfg}
              style={{ transformOrigin: '192px 124px' }}
            >
              <circle
                cx="192"
                cy="124"
                r="14"
                fill="url(#sam-chassis-metal)"
                stroke="#38BDF8"
                strokeWidth="2"
              />
              <circle cx="192" cy="124" r="5" fill={coreColor} opacity="0.85" />
              <path
                d="M 186 136 L 201 133 L 215 164 L 200 168 Z"
                fill="url(#sam-limb-metal)"
                stroke="rgba(56,189,248,0.45)"
                strokeWidth="1.6"
              />

              <motion.g
                animate={prefersReducedMotion ? {} : { rotate: choreo.rightElbow }}
                transition={transitionCfg}
                style={{ transformOrigin: '208px 166px' }}
              >
                <circle cx="208" cy="166" r="8" fill="#0B1324" stroke="#22D3EE" strokeWidth="1.8" />
                <path
                  d="M 201 172 L 215 170 L 224 202 L 211 206 Z"
                  fill="url(#sam-limb-metal)"
                  stroke="rgba(56,189,248,0.5)"
                  strokeWidth="1.6"
                />
                <line x1="211" y1="176" x2="216" y2="198" stroke="#22D3EE" strokeWidth="1.4" strokeOpacity="0.65" />

                <motion.g
                  animate={prefersReducedMotion ? {} : { rotate: choreo.rightWrist }}
                  transition={transitionCfg}
                  style={{ transformOrigin: '218px 204px' }}
                >
                  <circle cx="218" cy="204" r="5.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
                  <rect
                    x="209"
                    y="207"
                    width="18"
                    height="15"
                    rx="4"
                    fill="#182640"
                    stroke="#38BDF8"
                    strokeWidth="1.4"
                  />
                  <circle cx="218" cy="214" r="3" fill={coreColor} opacity="0.9" />
                  <rect
                    x="205"
                    y="207"
                    width="5"
                    height="11"
                    rx="2.5"
                    transform="rotate(22 207 209)"
                    fill="#1E293B"
                    stroke="#22D3EE"
                    strokeWidth="1.1"
                  />
                  {[209.5, 214, 218.5, 223].map((fx, i) => (
                    <motion.g
                      key={fx}
                      animate={
                        prefersReducedMotion
                          ? {}
                          : state === 'speaking' || action === 'greeting' || action === 'excited'
                            ? { rotate: [6 - i * 2, -9 + i * 2, 6 - i * 2] }
                            : { rotate: 0 }
                      }
                      transition={{ repeat: Infinity, duration: 0.65 + i * 0.08, ease: 'easeInOut' }}
                      style={{ transformOrigin: `${fx + 1.8}px 222px` }}
                    >
                      <rect
                        x={fx}
                        y="222"
                        width="3.6"
                        height={i === 1 || i === 2 ? 13 : 11}
                        rx="1.8"
                        fill="#1E293B"
                        stroke="#38BDF8"
                        strokeWidth="1"
                      />
                      <circle cx={fx + 1.8} cy={i === 1 || i === 2 ? 233 : 231} r="1.1" fill="#22D3EE" />
                    </motion.g>
                  ))}
                </motion.g>
              </motion.g>
            </motion.g>

            {/* NECK & ARTICULATED HEAD */}
            <rect x="131" y="96" width="18" height="22" rx="4" fill="#0B1324" stroke="#2563EB" strokeWidth="1.5" />
            <line x1="133" y1="104" x2="147" y2="104" stroke="#22D3EE" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="133" y1="110" x2="147" y2="110" stroke="#22D3EE" strokeOpacity="0.45" strokeWidth="1.2" />

            <motion.g
              animate={
                prefersReducedMotion
                  ? {}
                  : {
                      y: choreo.headY,
                      rotate: choreo.headRotate,
                    }
              }
              transition={transitionCfg}
              style={{ transformOrigin: '140px 104px' }}
            >
              <rect
                x="94"
                y="54"
                width="8"
                height="26"
                rx="3"
                fill="#0F172A"
                stroke={state === 'listening' || state === 'speaking' ? '#22D3EE' : '#334155'}
                strokeWidth="1.5"
              />
              <rect
                x="178"
                y="54"
                width="8"
                height="26"
                rx="3"
                fill="#0F172A"
                stroke={state === 'listening' || state === 'speaking' ? '#22D3EE' : '#334155'}
                strokeWidth="1.5"
              />
              <circle cx="98" cy="49" r="2.5" fill={coreColor} />
              <circle cx="182" cy="49" r="2.5" fill={coreColor} />

              <path
                d="M 102 68 Q 102 26 140 26 Q 178 26 178 68 L 173 96 Q 140 106 107 96 Z"
                fill="url(#sam-chassis-metal)"
                stroke="rgba(56,189,248,0.65)"
                strokeWidth="2"
              />
              <path d="M 132 30 L 148 30 L 144 40 L 136 40 Z" fill={coreColor} opacity="0.85" />

              <rect
                x="109"
                y="45"
                width="62"
                height="32"
                rx="10"
                fill="#030712"
                stroke="rgba(34,211,238,0.55)"
                strokeWidth="1.4"
              />

              {action === 'analyzing' && !prefersReducedMotion && (
                <motion.line
                  x1="113"
                  x2="167"
                  y1="61"
                  y2="61"
                  stroke="#22D3EE"
                  strokeWidth="1.5"
                  opacity="0.7"
                  animate={{ y: [-11, 11, -11] }}
                  transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
                />
              )}

              {/* Expressive Visor Eyes & Digital Brows */}
              <motion.g
                animate={
                  prefersReducedMotion
                    ? {}
                    : {
                        x: action === 'analyzing' ? [-4, 4, -4] : action === 'thinking' ? 3 : 0,
                        y: action === 'thinking' ? -3 : 0,
                      }
                }
                transition={{ repeat: action === 'analyzing' ? Infinity : 0, duration: 1.6 }}
              >
                <line
                  x1="119"
                  y1="50"
                  x2="133"
                  y2={50 + browTilt * 0.25}
                  stroke="#38BDF8"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  opacity="0.75"
                />
                <line
                  x1="147"
                  y1={50 + browTilt * 0.25}
                  x2="161"
                  y2="50"
                  stroke="#38BDF8"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  opacity="0.75"
                />
                <motion.rect
                  x="119"
                  y="55"
                  width="14"
                  height={eyeHeight}
                  rx="4"
                  fill="#38BDF8"
                  animate={prefersReducedMotion ? {} : { scaleY: [1, 1, 0.14, 1] }}
                  transition={{ repeat: Infinity, repeatDelay: 3.3, duration: 0.24 }}
                  style={{ transformOrigin: '126px 59px' }}
                />
                <motion.rect
                  x="147"
                  y="55"
                  width="14"
                  height={eyeHeight}
                  rx="4"
                  fill="#38BDF8"
                  animate={prefersReducedMotion ? {} : { scaleY: [1, 1, 0.14, 1] }}
                  transition={{ repeat: Infinity, repeatDelay: 3.3, duration: 0.24 }}
                  style={{ transformOrigin: '154px 59px' }}
                />
              </motion.g>

              {/* Voice-Reactive Mouth Harmonic Equalizer */}
              {[0, 1, 2, 3, 4].map((idx) => {
                const x = 123 + idx * 7.5;
                const mult = idx === 2 ? 1 : idx === 1 || idx === 3 ? 0.78 : 0.52;
                const barH =
                  state === 'speaking'
                    ? 4.5 + Math.max(0.2, audioLevel) * 12.5 * mult
                    : state === 'listening'
                      ? 3.5 + audioLevel * 7 * mult
                      : 2.8;
                return (
                  <motion.rect
                    key={idx}
                    x={x}
                    y={86 - barH / 2}
                    width="4"
                    height={barH}
                    rx="2"
                    fill={state === 'speaking' ? '#E0F2FE' : '#22D3EE'}
                    animate={
                      prefersReducedMotion
                        ? {}
                        : state === 'speaking'
                          ? { scaleY: [0.65, 1.55 * mult + 0.35, 0.7] }
                          : { scaleY: 1 }
                    }
                    transition={
                      state === 'speaking'
                        ? { repeat: Infinity, duration: 0.28 + idx * 0.05, ease: 'easeInOut' }
                        : { duration: 0.12 }
                    }
                    style={{ transformOrigin: `${x + 2}px 86px` }}
                  />
                );
              })}
            </motion.g>
          </motion.g>
        </svg>
      </button>

      <div className="flex flex-col items-center gap-0.5 text-center">
        <div className="flex items-center gap-2 text-xs text-slate-300 tracking-wide">
          <span className="font-medium text-cyan-300">SAM NEXUS</span>
          <span aria-hidden="true">·</span>
          <span>{STATE_LABEL[state]}</span>
          <span aria-hidden="true">·</span>
          <span className="text-blue-300">{ACTION_LABEL[action]}</span>
        </div>
        {actionNote && (
          <span className="text-[11px] text-slate-400 max-w-[230px] truncate">
            {actionNote}
          </span>
        )}
      </div>
    </div>
  );
};
