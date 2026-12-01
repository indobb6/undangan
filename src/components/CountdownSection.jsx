import React, { useState, useEffect } from 'react';
import { Clock, Heart } from 'lucide-react';
import useScrollReveal from '../hooks/useScrollReveal';

export default function CountdownSection({ targetDateStr, showBlessingCard = false }) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useScrollReveal();

  useEffect(() => {
    const parseLocalTargetDate = (str) => {
      const clean = (str || '2026-09-20').trim();
      const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 8, 0, 0).getTime();
      }
      const parsed = new Date(clean).getTime();
      return Number.isNaN(parsed) ? new Date(2026, 8, 20, 8, 0, 0).getTime() : parsed;
    };

    const targetDate = parseLocalTargetDate(targetDateStr);

    const calculateTime = () => {
      const now = new Date().getTime();
      const difference = targetDate - now;

      if (difference > 0) {
        setTimeLeft({
          days: Math.floor(difference / (1000 * 60 * 60 * 24)),
          hours: Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
          minutes: Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60)),
          seconds: Math.floor((difference % (1000 * 60)) / 1000),
        });
      } else {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
      }
    };

    calculateTime();
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [targetDateStr]);

  return (
    <section className={`w-full px-4 relative ${showBlessingCard ? 'py-10 space-y-6' : 'pt-8 pb-4'}`}>
      {showBlessingCard && (
        <div className="w-full max-w-sm mx-auto glass-card-romantic p-6 rounded-3xl border border-rosewood-200 shadow-md text-center space-y-3 slide-up">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rosewood-100 text-rosewood-800 text-[10px] font-bold uppercase tracking-wider">
            <Heart className="w-3 h-3 text-rosewood-600 fill-rosewood-600" />
            <span>Doa Restu & Kehadiran</span>
          </div>
          <p className="font-serif text-base text-rosewood-900 font-bold leading-relaxed" dir="rtl">
            بَارَكَ اللَّهُ لَكَ وَبَارَكَ عَلَيْكَ وَجَمَعَ بَيْنَكُمَا فِي خَيْرٍ
          </p>
          <p className="text-[11px] text-espresso-800 italic leading-relaxed font-serif">
            "Semoga Allah memberkahi kalian berdua dan menghimpun kalian dalam kebaikan."
          </p>
          <div className="flex items-center justify-center gap-3 opacity-60 pt-1">
            <div className="h-[1px] w-10 bg-rosewood-300" />
            <div className="w-1.5 h-1.5 rotate-45 bg-rosewood-600" />
            <div className="h-[1px] w-10 bg-rosewood-300" />
          </div>
          <p className="text-[11px] text-espresso-700 leading-relaxed">
            Kehadiran serta doa restu Bapak/Ibu/Saudara/i merupakan karunia dan hadiah terindah bagi kami.
          </p>
        </div>
      )}

      <div className="w-full max-w-sm mx-auto space-y-3 text-center">
        {/* Header Countdown */}
        <div className="space-y-1 slide-up">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rosewood-100 text-rosewood-800 text-[10px] font-bold uppercase tracking-wider">
            <Clock className="w-3 h-3 text-rosewood-600 animate-spin-slow" />
            <span>Menghitung Hari Bahagia</span>
          </div>
          <h3 className="font-serif text-lg font-bold text-rosewood-900">
            Waktu Menuju Hari Pernikahan
          </h3>
          <p className="text-[11px] text-espresso-700">
            Tiada yang lebih berharga selain doa restu dan kehadiran Anda di hari istimewa kami.
          </p>
        </div>

        {/* 4 Counter Boxes */}
        <div className="grid grid-cols-4 gap-2.5 pt-1 slide-up">
          <div className="glass-card-romantic p-3 rounded-2xl border border-rosewood-200/90 shadow-md text-center transform hover:scale-105 transition">
            <div className="text-xl sm:text-2xl font-bold font-serif text-rosewood-800">
              {String(timeLeft.days).padStart(2, '0')}
            </div>
            <div className="text-[9px] text-espresso-700 uppercase font-bold tracking-wider mt-0.5">
              Hari
            </div>
          </div>

          <div className="glass-card-romantic p-3 rounded-2xl border border-rosewood-200/90 shadow-md text-center transform hover:scale-105 transition">
            <div className="text-xl sm:text-2xl font-bold font-serif text-rosewood-800">
              {String(timeLeft.hours).padStart(2, '0')}
            </div>
            <div className="text-[9px] text-espresso-700 uppercase font-bold tracking-wider mt-0.5">
              Jam
            </div>
          </div>

          <div className="glass-card-romantic p-3 rounded-2xl border border-rosewood-200/90 shadow-md text-center transform hover:scale-105 transition">
            <div className="text-xl sm:text-2xl font-bold font-serif text-rosewood-800">
              {String(timeLeft.minutes).padStart(2, '0')}
            </div>
            <div className="text-[9px] text-espresso-700 uppercase font-bold tracking-wider mt-0.5">
              Menit
            </div>
          </div>

          <div className="glass-card-romantic p-3 rounded-2xl border border-rosewood-200/90 shadow-md text-center transform hover:scale-105 transition">
            <div className="text-xl sm:text-2xl font-bold font-serif text-rosewood-800">
              {String(timeLeft.seconds).padStart(2, '0')}
            </div>
            <div className="text-[9px] text-espresso-700 uppercase font-bold tracking-wider mt-0.5">
              Detik
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
