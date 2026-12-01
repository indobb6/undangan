import React, { useState, useEffect, useRef } from 'react';
import { Volume2, VolumeX, Music } from 'lucide-react';

export default function MusicPlayer({ musicUrl, autoPlayTrigger }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [youtubeId, setYoutubeId] = useState(null);
  const audioRef = useRef(null);

  // Extract YouTube ID if valid
  const getYouTubeId = (url) => {
    if (!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return match && match[2].length === 11 ? match[2] : null;
  };

  useEffect(() => {
    const ytId = getYouTubeId(musicUrl);
    setYoutubeId(ytId);
  }, [musicUrl]);

  const sendYouTubeCommand = (func) => {
    const iframe = document.getElementById('youtube-audio-iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage(`{"event":"command","func":"${func}","args":""}`, '*');
    }
  };

  useEffect(() => {
    if (autoPlayTrigger) {
      if (!youtubeId && audioRef.current) {
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch((err) => console.warn('Audio play error:', err));
      } else if (youtubeId) {
        setIsPlaying(true);
        sendYouTubeCommand('playVideo');
        // Retry singkat jika iframe YouTube baru selesai dimuat
        setTimeout(() => sendYouTubeCommand('playVideo'), 500);
      }
    }
  }, [autoPlayTrigger, youtubeId]);

  const togglePlay = () => {
    if (youtubeId) {
      const nextPlaying = !isPlaying;
      setIsPlaying(nextPlaying);
      sendYouTubeCommand(nextPlaying ? 'playVideo' : 'pauseVideo');
    } else if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(console.error);
      }
    }
  };

  return (
    <div className="fixed top-4 right-4 sm:top-6 sm:right-[max(1.5rem,calc(50%-220px))] z-40">
      {youtubeId ? (
        <iframe
          id="youtube-audio-iframe"
          className="hidden"
          width="0"
          height="0"
          src={`https://www.youtube.com/embed/${youtubeId}?enablejsapi=1&autoplay=0&loop=1&playlist=${youtubeId}`}
          allow="autoplay"
        />
      ) : (
        <audio
          ref={audioRef}
          src={musicUrl || 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3'}
          loop
        />
      )}

      <button
        onClick={togglePlay}
        className={`w-11 h-11 rounded-full flex items-center justify-center shadow-xl transition-all border transform hover:scale-110 active:scale-95 ${
          isPlaying
            ? 'bg-rosewood-700 text-white border-rosewood-500 animate-spin-slow shadow-rosewood-700/40 ring-2 ring-rosewood-200/50'
            : 'bg-white/95 text-rosewood-700 border-rosewood-200 backdrop-blur-md hover:bg-rosewood-50 shadow-md ring-1 ring-rosewood-100'
        }`}
        title={isPlaying ? 'Matikan Suara Musik' : 'Putar Musik'}
        aria-label={isPlaying ? 'Matikan Suara Musik' : 'Putar Musik'}
      >
        {isPlaying ? (
          <Volume2 className="w-5 h-5 text-white" />
        ) : (
          <VolumeX className="w-5 h-5 text-rosewood-700" />
        )}
      </button>
    </div>
  );
}
