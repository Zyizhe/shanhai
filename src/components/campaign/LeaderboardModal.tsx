import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  buildLeaderboard,
  WORSHIP_DANMAKU,
  type LeaderboardRow,
  type LeaderboardType,
} from '@/data/rankings';
import { SPIRIT_MAP } from '@/data/spirits';
import { getTodayKey, useGameStore } from '@/store/useGameStore';
import { emitRewardFly } from '@/utils/rewardFlyer';
import { playPaymentDing, playTap } from '@/utils/sfx';
import { SealBadge } from '@/components/common/SealBadge';
import {
  IconClose,
  IconCoin,
  IconCrown,
  IconJade,
} from '@/components/common/WoodcutIcons';

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
}

const BOARD_TABS: Array<{ id: LeaderboardType; label: string }> = [
  { id: 'power', label: '战力榜' },
  { id: 'campaign', label: '推图榜' },
  { id: 'tower', label: '不周山' },
  { id: 'whale', label: '豪气榜' },
];

const RANK_MEDAL_STYLE: Record<
  1 | 2 | 3,
  {
    bg: string;
    border: string;
    text: string;
    label: string;
    rowBg: string;
    rowBorder: string;
  }
> = {
  1: {
    bg: 'linear-gradient(145deg, #F5DA8B 0%, #D49D2A 100%)',
    border: '#8A5C0C',
    text: '#472D04',
    label: '魁',
    rowBg: 'linear-gradient(90deg, #FBF2D9 0%, #FAF7F0 100%)',
    rowBorder: 'rgba(138, 92, 12, 0.5)',
  },
  2: {
    bg: 'linear-gradient(145deg, #F1F4F7 0%, #BAC4CE 100%)',
    border: '#5E6B78',
    text: '#28313A',
    label: '亚',
    rowBg: 'linear-gradient(90deg, #F1F4F6 0%, #FAF7F0 100%)',
    rowBorder: 'rgba(94, 107, 120, 0.42)',
  },
  3: {
    bg: 'linear-gradient(145deg, #ECC5A2 0%, #BC7A49 100%)',
    border: '#7A451E',
    text: '#3A1E0A',
    label: '季',
    rowBg: 'linear-gradient(90deg, #F7ECE2 0%, #FAF7F0 100%)',
    rowBorder: 'rgba(122, 69, 30, 0.4)',
  },
};

function AvatarChip({
  spiritId,
  isPlayer,
  rank,
}: {
  spiritId: string;
  isPlayer: boolean;
  rank: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const def = SPIRIT_MAP[spiritId];

  useEffect(() => {
    setImgFailed(false);
  }, [spiritId]);

  const borderClass = isPlayer
    ? 'border-[#C62F24]'
    : rank === 1
      ? 'border-[#A67418]'
      : rank === 2
        ? 'border-[#6D7985]'
        : rank === 3
          ? 'border-[#96582A]'
          : 'border-[#171614]/22';

  return (
    <div
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[9px] border-[1.5px] bg-[#EDE6D8] ${borderClass}`}
    >
      {def && !imgFailed ? (
        <img
          src={def.portraitPath}
          alt={def.name}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <span className="font-display text-[15px] font-bold text-[#171614]">
          {def?.glyph ?? '灵'}
        </span>
      )}
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1 || rank === 2 || rank === 3) {
    const medal = RANK_MEDAL_STYLE[rank];
    return (
      <div
        aria-label={`第 ${rank} 名`}
        className="relative flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-[9px] border-[1.5px] shadow-[0_2px_6px_rgba(23,22,20,0.14)]"
        style={{
          background: medal.bg,
          borderColor: medal.border,
          color: medal.text,
        }}
      >
        <span className="font-display text-[12px] font-black leading-none">
          {medal.label}
        </span>
        <span className="tabular-nums mt-[1px] text-[8px] font-bold leading-none opacity-85">
          #{rank}
        </span>
      </div>
    );
  }

  return (
    <div className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#171614]/14 bg-[#EDE6D8]/70 text-[12px] font-bold text-[#4B453C]">
      {rank}
    </div>
  );
}

function LeaderboardEntryRow({
  row,
  rowRef,
}: {
  row: LeaderboardRow;
  rowRef?: (el: HTMLDivElement | null) => void;
}) {
  const medal =
    row.rank === 1 || row.rank === 2 || row.rank === 3
      ? RANK_MEDAL_STYLE[row.rank]
      : null;

  return (
    <div
      ref={rowRef}
      className={`relative flex items-center gap-2 rounded-[10px] border px-2 py-2 transition-colors ${
        row.isPlayer
          ? 'border-[#C62F24]/85 bg-[#FBF0EC] shadow-[0_3px_10px_rgba(198,47,36,0.14)]'
          : ''
      }`}
      style={
        row.isPlayer
          ? undefined
          : medal
            ? { background: medal.rowBg, borderColor: medal.rowBorder }
            : { backgroundColor: '#FAF7F0', borderColor: 'rgba(23, 22, 20, 0.14)' }
      }
    >
      <RankBadge rank={row.rank} />
      <AvatarChip spiritId={row.spiritId} isPlayer={row.isPlayer} rank={row.rank} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <span
            className={`font-display truncate text-[12.5px] font-bold leading-tight ${
              row.isPlayer ? 'text-[#9F2219]' : 'text-[#171614]'
            }`}
          >
            {row.name}
          </span>
          {row.isPlayer ? (
            <SealBadge tone="cinnabar" className="!px-1 !py-[0.5px] !text-[8.5px]">
              本尊
            </SealBadge>
          ) : null}
          <span className="tabular-nums inline-flex shrink-0 items-center rounded-[4px] border border-[#8A5C0C]/35 bg-[#F6E9C8] px-1 py-[0.5px] text-[8.5px] font-bold leading-none text-[#7D5710]">
            V{row.vipLevel}
          </span>
        </div>
        <div className="mt-0.5 truncate text-[10px] text-[#6A6256]">
          {row.title}
        </div>
      </div>

      <div className="shrink-0 text-right leading-tight">
        <div
          className={`tabular-nums text-[12.5px] font-bold ${
            row.isPlayer
              ? 'text-[#B4251B]'
              : row.rank === 1
                ? 'text-[#8A5C0C]'
                : 'text-[#171614]'
          }`}
        >
          {row.displayValue}
        </div>
        <div className="mt-0.5 text-[9px] text-[#6A6256]">{row.sublabel}</div>
      </div>
    </div>
  );
}

export function LeaderboardModal({ open, onClose }: LeaderboardModalProps) {
  const save = useGameStore((s) => s.save);
  const claimLeaderboardWorship = useGameStore((s) => s.claimLeaderboardWorship);
  const showToast = useGameStore((s) => s.showToast);

  const [activeBoard, setActiveBoard] = useState<LeaderboardType>('power');
  const [danmakuOffset, setDanmakuOffset] = useState(0);
  const [claimBanner, setClaimBanner] = useState<string | null>(null);
  const playerRowRef = useRef<HTMLDivElement | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const result = useMemo(
    () => buildLeaderboard(save, activeBoard),
    [save, activeBoard],
  );

  const today = getTodayKey();
  const worshipClaimed =
    !save.settings.gmMode && save.social?.lastWorshipDate === today;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playTap();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      setDanmakuOffset((prev) => (prev + 1) % WORSHIP_DANMAKU.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const row1Lines = [0, 1].map(
    (idx) => WORSHIP_DANMAKU[(danmakuOffset + idx) % WORSHIP_DANMAKU.length],
  );
  const row2Lines = [2, 3].map(
    (idx) => WORSHIP_DANMAKU[(danmakuOffset + idx + 5) % WORSHIP_DANMAKU.length],
  );

  const handleLocateMe = () => {
    playTap();
    playerRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleClaimWorship = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const res = claimLeaderboardWorship();
    if (!res.ok) {
      playTap();
      showToast(res.error);
      return;
    }
    emitRewardFly({
      originX: rect.left + rect.width / 2,
      originY: rect.top + rect.height / 2,
      items: [
        { kind: 'jade', count: 10 },
        { kind: 'copper', count: 10 },
      ],
    });
    playPaymentDing();
    setClaimBanner(`已收下全服膜拜回礼：仙玉 +${res.jade}、铜钱 +${res.copper.toLocaleString('zh-CN')}`);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setClaimBanner(null);
      bannerTimerRef.current = null;
    }, 3200);
  };

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.phone-frame')
      : null;

  const content = (
    <div
      className="absolute inset-0 z-[55] flex items-center justify-center p-2.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
      onClick={() => {
        playTap();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="八荒风云战力榜"
        className="relative flex max-h-[90%] w-full flex-col overflow-hidden rounded-[15px] border-[1.5px] border-[#171614]/60 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 20px 46px rgba(23, 22, 20, 0.36), 0 4px 12px rgba(23, 22, 20, 0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[11px] border border-[#171614]/16 bg-[#FAF7F0]">
          {/* 头部 */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/14 bg-gradient-to-r from-[#2A221A] via-[#1C1A17] to-[#2A221A] px-3 py-2.5 text-[#FAF7F0]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#E5C989]/55 bg-[#C62F24] text-[#FFF3D6]">
                <IconCrown className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display truncate text-[15px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                    八荒风云榜
                  </h2>
                  <SealBadge tone="gold" className="!py-[0.5px] !text-[9px]">
                    全服热议
                  </SealBadge>
                </div>
                <p className="truncate text-[9.5px] text-[#D8CEBC]">
                  十八路仙友同台较量 · 实付 ¥0 亦能问鼎
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              aria-label="关闭八荒风云榜"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FAF7F0]/22 bg-[#FAF7F0]/10 text-[#FAF7F0] transition-colors hover:bg-[#FAF7F0]/18 active:scale-95"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {/* 4 签切换栏 */}
          <div className="shrink-0 border-b border-[#171614]/12 bg-[#EDE6D8] px-2.5 py-2">
            <div className="grid grid-cols-4 gap-1 rounded-[9px] border border-[#171614]/12 bg-[#E3DAC8] p-[3px]">
              {BOARD_TABS.map((tab) => {
                const active = tab.id === activeBoard;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      playTap();
                      setActiveBoard(tab.id);
                    }}
                    className={`rounded-[7px] py-1.5 text-[11px] font-bold tracking-[0.02em] transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#C62F24] text-[#FAF7F0] shadow-[0_2px_6px_rgba(198,47,36,0.28)]'
                        : 'text-[#4B453C] hover:bg-[#FAF7F0]/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 顶部 2 行轻松膜拜弹幕条 */}
          <div className="shrink-0 space-y-1 border-b border-[#171614]/10 bg-[#F3ECE0] px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 overflow-hidden">
              <span className="shrink-0 rounded-[4px] border border-[#8A5C0C]/32 bg-[#F6E9C8] px-1 py-[1px] text-[8.5px] font-bold leading-none text-[#7D5710]">
                弹幕
              </span>
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                {row1Lines.map((line, i) => (
                  <span
                    key={`r1-${danmakuOffset}-${i}`}
                    className="folio-leaf-enter truncate rounded-full border border-[#171614]/14 bg-[#FAF7F0] px-2 py-[2px] text-[9.5px] font-medium text-[#4B453C]"
                  >
                    「{line}」
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5 overflow-hidden pl-4">
              {row2Lines.map((line, i) => (
                <span
                  key={`r2-${danmakuOffset}-${i}`}
                  className="folio-leaf-enter truncate rounded-full border border-[#C62F24]/22 bg-[#FBF0EC] px-2 py-[2px] text-[9.5px] font-medium text-[#8C2B22]"
                >
                  {line}
                </span>
              ))}
            </div>
          </div>

          {/* 玩家当前名次高亮条 */}
          <div className="shrink-0 border-b border-[#C62F24]/24 bg-[#FBF0EC] px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-display tabular-nums text-[13px] font-bold text-[#9F2219]">
                    当前第 {result.playerRank} 名
                  </span>
                  <span className="tabular-nums rounded-[5px] border border-[#C62F24]/30 bg-[#FAF7F0] px-1.5 py-[1px] text-[10px] font-bold text-[#171614]">
                    {result.playerRow.displayValue}
                  </span>
                  <span className="tabular-nums text-[9.5px] text-[#7D5710]">
                    VIP{result.playerRow.vipLevel}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[10px] font-medium text-[#5A473E]">
                  {result.nextRivalGapText}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLocateMe}
                className="btn-chop-paper shrink-0 px-2 py-1 text-[10px] font-bold text-[#B4251B]"
              >
                定位本尊
              </button>
            </div>
          </div>

          {/* 榜单列表 */}
          <div className="scroll-pane min-h-0 flex-1 space-y-1.5 bg-[#F5F1E8] p-2.5">
            {result.rows.map((row) => (
              <LeaderboardEntryRow
                key={`${activeBoard}-${row.id}`}
                row={row}
                rowRef={
                  row.isPlayer
                    ? (el) => {
                        playerRowRef.current = el;
                      }
                    : undefined
                }
              />
            ))}
          </div>

          {/* 底部固定全服膜拜领奖栏 */}
          <div className="shrink-0 space-y-1.5 border-t border-[#171614]/14 bg-[#EDE6D8] px-3 py-2.5">
            {claimBanner ? (
              <div className="folio-leaf-enter rounded-[8px] border border-[#1C634D]/35 bg-[#DCECE5] px-2.5 py-1 text-center text-[10.5px] font-bold text-[#1C634D]">
                {claimBanner}
              </div>
            ) : null}

            <button
              type="button"
              disabled={worshipClaimed}
              onClick={handleClaimWorship}
              className={`flex h-[42px] w-full items-center justify-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-bold tracking-[0.03em] ${
                worshipClaimed
                  ? 'btn-chop-paper text-[#6A6256]'
                  : 'btn-chop-cinnabar text-[#FAF7F0] ring-1 ring-inset ring-[#FAF7F0]/26'
              }`}
            >
              {worshipClaimed ? (
                <span>今日已领全服膜拜回礼（明日再享）</span>
              ) : (
                <>
                  <span>收下全服膜拜回礼</span>
                  <span className="inline-flex items-center gap-0.5 rounded-[5px] border border-[#FFF2D2]/40 bg-[#FAF7F0]/14 px-1.5 py-[1px] text-[10px] tabular-nums">
                    <IconJade className="h-3 w-3 text-[#F6E9C8]" />
                    +388
                  </span>
                  <span className="inline-flex items-center gap-0.5 rounded-[5px] border border-[#FFF2D2]/40 bg-[#FAF7F0]/14 px-1.5 py-[1px] text-[10px] tabular-nums">
                    <IconCoin className="h-3 w-3 text-[#F6E9C8]" />
                    +2万
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
