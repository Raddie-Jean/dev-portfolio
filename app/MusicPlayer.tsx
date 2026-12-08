"use client";

/* eslint-disable @next/next/no-img-element -- Radio artwork is already sized and compressed for Vinext. */

import {
  Heart,
  MusicNotes,
  Pause,
  Play,
  Plus,
  Repeat,
  RepeatOnce,
  Shuffle,
  SkipBack,
  SkipForward,
  SpeakerHigh,
} from "@phosphor-icons/react";
import { type ChangeEvent, type CSSProperties, useEffect, useRef, useState } from "react";

const SUNNY_WALK_LENGTH = 16;
const DEFAULT_VOLUME = 0.38;
const FAVORITES_KEY = "raddie-radio-favorites";
const BANDS = [60, 130, 225, 360, 560, 850, 1300, 2100, 3900];
const repeatLabels = { one: "单曲循环", all: "列表循环", off: "关闭循环" } as const;
type RepeatMode = keyof typeof repeatLabels;

type RadioTrack = {
  id: string;
  title: string;
  english: string;
  art?: string;
  audio: string | null;
  length: number;
};

const radioTracks: RadioTrack[] = [
  {
    id: "sunny-walk",
    title: "萝卜狗的晴天散步",
    english: "RADDIE SUNNY WALK",
    art: "/assets/home/radio/raddie-ip-avatar-meadow-v2.png",
    audio: null,
    length: SUNNY_WALK_LENGTH,
  },
  {
    id: "warm-wind-canon",
    title: "萝卜狗的暖风卡农",
    english: "WARM WIND CANON",
    art: "/assets/home/radio/warm-wind-canon-cover.png",
    audio: "/assets/home/radio/warm-wind-canon.m4a",
    length: 64 * 60 / 84,
  },
  {
    id: "moonlight-lullaby",
    title: "萝卜狗的月光摇篮曲",
    english: "MOONLIGHT LULLABY",
    art: "/assets/home/radio/moonlight-lullaby-cover.png",
    audio: "/assets/home/radio/moonlight-lullaby.m4a",
    length: 48 * 60 / 54,
  },
];

function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function shuffleFrom(length: number, current: number) {
  const upcoming = Array.from({ length }, (_, index) => index).filter(index => index !== current);
  for (let i = upcoming.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
  }
  return [current, ...upcoming];
}

function readFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(FAVORITES_KEY) ?? "[]");
    return Array.isArray(stored)
      ? radioTracks.filter(track => stored.includes(track.id)).map(track => track.id)
      : [];
  } catch {
    return [];
  }
}

function createSunnyWalkLoop() {
  const sampleRate = 16000;
  const sampleCount = sampleRate * SUNNY_WALK_LENGTH;
  const buffer = new ArrayBuffer(44 + sampleCount * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + sampleCount * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, sampleCount * 2, true);

  const chords = [
    [261.63, 329.63, 392],
    [349.23, 440, 523.25],
    [392, 493.88, 587.33],
    [220, 261.63, 329.63],
  ];
  const melodies = [
    [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 880, 783.99],
    [659.25, 783.99, 880, 783.99, 659.25, 587.33, 659.25, 783.99],
    [783.99, 880, 987.77, 880, 783.99, 659.25, 783.99, 880],
    [659.25, 783.99, 880, 987.77, 880, 783.99, 659.25, 587.33],
  ];
  const arpeggioPattern = [0, 1, 2, 1, 0, 1, 2, 1];

  for (let index = 0; index < sampleCount; index += 1) {
    const time = index / sampleRate;
    const section = Math.floor(time / 4) % chords.length;
    const localTime = time % 4;
    const chord = chords[section];
    const noteIndex = Math.floor(localTime / 0.5) % arpeggioPattern.length;
    const noteTime = localTime % 0.5;
    const arpeggioFrequency = chord[arpeggioPattern[noteIndex]];
    const melodyFrequency = melodies[section][noteIndex];
    const pluckEnvelope = Math.exp(-noteTime * 8) * Math.min(1, noteTime * 80);
    const melodyEnvelope = Math.exp(-noteTime * 5) * Math.min(1, noteTime * 60);
    const padEnvelope = 0.75 + Math.sin(Math.PI * 2 * localTime / 4) * 0.08;
    let sample = 0;

    for (const frequency of chord) {
      sample += Math.sin(Math.PI * 2 * frequency * time) * 0.028 * padEnvelope;
      sample += Math.sin(Math.PI * 2 * frequency * 2 * time) * 0.006 * padEnvelope;
    }

    sample += Math.sin(Math.PI * 2 * arpeggioFrequency * time) * pluckEnvelope * 0.13;
    sample += Math.sin(Math.PI * 2 * arpeggioFrequency * 2 * time) * pluckEnvelope * 0.018;
    sample += Math.sin(Math.PI * 2 * melodyFrequency * time) * melodyEnvelope * 0.055;
    const output = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + index * 2, output * 32767, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function MusicPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const spectrumRef = useRef<HTMLDivElement>(null);
  const sunnyWalkSource = useRef<string | null>(null);
  const localSources = useRef(new Set<string>());
  const playback = useRef({
    wanted: false,
    request: 0,
    context: null as AudioContext | null,
    analyser: null as AnalyserNode | null,
  });
  const shuffledOrder = useRef<number[] | null>(null);
  const [tracks, setTracks] = useState(radioTracks);
  const [trackIndex, setTrackIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("one");
  const [shuffle, setShuffle] = useState(false);
  const [favorites, setFavorites] = useState(readFavorites);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const track = tracks[trackIndex];
  const trackLength = duration ?? track.length;
  const favorite = favorites.includes(track.id);
  const seekFill = trackLength ? Math.min(currentTime / trackLength * 100, 100) : 0;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const session = playback.current;
    const importedSources = localSources.current;
    const url = URL.createObjectURL(createSunnyWalkLoop());
    sunnyWalkSource.current = url;
    audio.src = url;
    audio.volume = DEFAULT_VOLUME;
    audio.load();
    return () => {
      session.request++;
      session.wanted = false;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
      importedSources.forEach(source => URL.revokeObjectURL(source));
      importedSources.clear();
      if (session.context && session.context.state !== "closed") {
        void session.context.close().catch(() => {});
      }
      session.context = null;
      session.analyser = null;
      sunnyWalkSource.current = null;
    };
  }, []);

  useEffect(() => {
    const bars = spectrumRef.current?.children;
    const analyser = playback.current.analyser;
    if (!playing || !bars || !analyser) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const samples = new Uint8Array(analyser.frequencyBinCount);
    const resolution = analyser.context.sampleRate / analyser.fftSize;
    let frame = 0;
    let lastPaint = -Infinity;
    const reset = () => {
      for (const bar of bars) (bar as HTMLElement).style.removeProperty("--level");
    };
    const draw = (time: number) => {
      if (time - lastPaint >= 70) {
        lastPaint = time;
        analyser.getByteFrequencyData(samples);
        Array.from(bars).forEach((bar, index) => {
          const start = Math.floor(BANDS[index] / resolution);
          const end = Math.ceil(BANDS[index + 1] / resolution);
          let peak = 0;
          for (let bin = start; bin < end; bin++) peak = Math.max(peak, samples[bin] ?? 0);
          (bar as HTMLElement).style.setProperty("--level", String(Math.round(peak / 255 * 9)));
        });
      }
      frame = requestAnimationFrame(draw);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (document.hidden || reducedMotion.matches) reset();
      else frame = requestAnimationFrame(draw);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", sync);
      reducedMotion.removeEventListener("change", sync);
      reset();
    };
  }, [playing]);

  const play = (audio: HTMLAudioElement) => {
    const session = playback.current;
    const request = ++session.request;
    session.wanted = true;
    setFailed(false);
    if (!session.context && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && window.AudioContext) {
      let context: AudioContext | undefined;
      try {
        context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        analyser.minDecibels = -78;
        analyser.maxDecibels = -32;
        analyser.connect(context.destination);
        context.createMediaElementSource(audio).connect(analyser);
        session.context = context;
        session.analyser = analyser;
      } catch {
        void context?.close().catch(() => {});
      }
    }
    if (session.context && session.context.state !== "running") {
      void session.context.resume().catch(() => {});
    }
    // Call within the click handler so mobile browsers retain the user gesture.
    void audio.play().catch(() => {
      if (request !== session.request) return;
      session.wanted = false;
      setPlaying(false);
      setFailed(true);
    });
  };

  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio || !audio.src) return;
    if (playback.current.wanted) {
      playback.current.request++;
      playback.current.wanted = false;
      audio.pause();
    } else {
      if (audio.error) audio.load();
      play(audio);
    }
  };

  const loadTrack = (next: RadioTrack, nextIndex: number) => {
    const audio = audioRef.current;
    const source = next.audio ?? sunnyWalkSource.current;
    if (!audio || !source) return;
    const resume = playback.current.wanted;
    playback.current.request++;
    audio.pause();
    setTrackIndex(nextIndex);
    setFailed(false);
    setNotice("");
    setPlaying(false);
    setCurrentTime(0);
    setDuration(null);
    audio.src = source;
    audio.load();
    if (resume) play(audio);
  };

  const skipTrack = (direction: -1 | 1, atEnd = false) => {
    const order = shuffledOrder.current;
    const position = order ? order.indexOf(trackIndex) : trackIndex;
    if (atEnd && repeat === "off" && position === tracks.length - 1) {
      playback.current.wanted = false;
      setPlaying(false);
      return;
    }
    const nextPosition = (position + direction + tracks.length) % tracks.length;
    const nextIndex = order ? order[nextPosition] : nextPosition;
    loadTrack(tracks[nextIndex], nextIndex);
  };

  const toggleShuffle = () => {
    shuffledOrder.current = shuffle ? null : shuffleFrom(tracks.length, trackIndex);
    setShuffle(!shuffle);
  };

  const toggleFavorite = () => {
    const next = favorite ? favorites.filter(id => id !== track.id) : [...favorites, track.id];
    setFavorites(next);
    try {
      // Do not persist local file names or blob URLs.
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(
        next.filter(id => radioTracks.some(item => item.id === id)),
      ));
    } catch {}
  };

  const addTracks = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    const added = files.filter(file => file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|opus|flac|webm)$/i.test(file.name))
      .map(file => {
        const source = URL.createObjectURL(file);
        localSources.current.add(source);
        return {
          id: source,
          title: file.name.replace(/\.[^.]+$/, "") || file.name,
          english: "LOCAL AUDIO",
          length: 0,
          audio: source,
        };
      });
    if (!added.length) {
      setNotice("请选择音频文件");
      return;
    }
    const nextTracks = [...tracks, ...added];
    if (shuffle) shuffledOrder.current = shuffleFrom(nextTracks.length, tracks.length);
    setTracks(nextTracks);
    loadTrack(added[0], tracks.length);
    setNotice(`已添加 ${added.length} 首本地曲目`);
  };

  return (
    <div className="music-player">
      <audio
        ref={audioRef}
        loop={repeat === "one"}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => skipTrack(1, true)}
        onLoadedMetadata={(event) => {
          const length = event.currentTarget.duration;
          if (Number.isFinite(length) && length > 0) setDuration(length);
        }}
        onError={() => {
          playback.current.wanted = false;
          setPlaying(false);
          setFailed(true);
        }}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
      />

      <div className="music-player-screen">
        {track.art ? (
          <img
            className="music-player-art"
            src={track.art}
            width={240}
            height={240}
            alt={`《${track.title}》专辑封面`}
            decoding="async"
          />
        ) : (
          <div className="music-player-art music-player-art-placeholder" aria-hidden="true">
            <MusicNotes size={24} weight="fill" />
          </div>
        )}
        <div className="music-player-copy" aria-live="polite" aria-atomic="true">
          <strong title={track.title}>{track.title}</strong>
          <small>{failed ? "无法播放，请重试或切歌" : track.english}</small>
        </div>
        <div className="music-player-spectrum" ref={spectrumRef} aria-hidden="true">
          {BANDS.slice(1).map(band => <i key={band} />)}
        </div>
        <div className="music-player-controls">
          <input
            className="music-player-progress"
            type="range"
            min="0"
            max={trackLength}
            step="0.1"
            value={Math.min(currentTime, trackLength)}
            style={{ "--seek-fill": `${seekFill}%` } as CSSProperties}
            disabled={duration === null}
            onChange={(event) => {
              const nextTime = Number(event.target.value);
              setCurrentTime(nextTime);
              if (audioRef.current) audioRef.current.currentTime = nextTime;
            }}
            aria-label="音乐播放进度"
            aria-valuetext={`${formatTime(currentTime)} / ${formatTime(trackLength)}`}
          />
          <div className="music-player-readout">
            <span aria-hidden="true">{formatTime(currentTime)}</span>
            <label className="music-player-volume">
              <SpeakerHigh weight="fill" aria-hidden="true" />
              <span className="sr-only">音乐音量</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume}
                onChange={(event) => {
                  const nextVolume = Number(event.target.value);
                  setVolume(nextVolume);
                  if (audioRef.current) audioRef.current.volume = nextVolume;
                }}
              />
            </label>
            <span aria-hidden="true">{trackLength ? formatTime(trackLength) : "–:––"}</span>
          </div>
        </div>
      </div>
      <div className="music-player-transport" role="group" aria-label="播放控制">
        <button
          type="button"
          aria-label={`循环模式：${repeatLabels[repeat]}`}
          aria-pressed={repeat !== "off"}
          title={`${repeatLabels[repeat]} · 点击切换`}
          onClick={() => setRepeat(repeat === "one" ? "all" : repeat === "all" ? "off" : "one")}
        >
          {repeat === "one" ? <RepeatOnce weight="bold" aria-hidden="true" /> : <Repeat weight="bold" aria-hidden="true" />}
        </button>
        <button type="button" aria-label="随机播放" aria-pressed={shuffle} title="随机播放" onClick={toggleShuffle}>
          <Shuffle weight="bold" aria-hidden="true" />
        </button>
        <button type="button" className="music-player-skip" aria-label="上一首" title="上一首" onClick={() => skipTrack(-1)}>
          <SkipBack weight="fill" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="music-player-toggle"
          aria-label={playing ? "暂停音乐" : "播放音乐"}
          onClick={togglePlayback}
        >
          {playing ? <Pause weight="fill" aria-hidden="true" /> : <Play weight="fill" aria-hidden="true" />}
        </button>
        <button type="button" className="music-player-skip" aria-label="下一首" title="下一首" onClick={() => skipTrack(1)}>
          <SkipForward weight="fill" aria-hidden="true" />
        </button>
        <button type="button" aria-label="添加本地音乐" title="添加本地音乐（不上传）" onClick={() => fileInputRef.current?.click()}>
          <Plus weight="bold" aria-hidden="true" />
        </button>
        <button type="button" aria-label="收藏当前曲目" aria-pressed={favorite} title={favorite ? "取消收藏" : "收藏当前曲目"} onClick={toggleFavorite}>
          <Heart weight={favorite ? "fill" : "bold"} aria-hidden="true" />
        </button>
      </div>
      <input ref={fileInputRef} type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.webm" multiple hidden onChange={addTracks} />
      <p className="sr-only" role="status">{notice}</p>
    </div>
  );
}
