import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { 
  Settings, Users, QrCode, Save, Plus, Copy, Trash2, CheckCircle2, 
  Database, Music, CreditCard, Check, Search, Share2, Layers, Heart,
  FileSpreadsheet, Download, Filter, ArrowUpDown, MapPin, Calendar, Clock, ExternalLink,
  Image as ImageIcon, Upload, X, BookOpen, Utensils, UserCheck, RotateCcw,
  MessageSquare, Sparkles, RefreshCw, Lock, Unlock, Eye, EyeOff, KeyRound, ShieldCheck, LogOut
} from 'lucide-react';
import { 
  getAllEvents, getWeddingSettings, saveWeddingSettings, createNewEvent,
  getGuestsByEvent, addOrUpdateGuest, deleteGuest, deleteEvent,
  checkInGuest, undoCheckInGuest, redeemFoodVoucher
} from '../services/store';
import { isSupabaseConfigured } from '../lib/supabase';
import { formatDirectImageUrl, compressImageFileToBase64 } from '../utils/imageUrl';
import { getMasterPassword, setMasterPassword, syncMasterPassword, logoutAdminSession } from '../utils/adminAuth';
import { formatRsvpDeadline, isRsvpDeadlinePassed } from '../utils/rsvpDeadline';

export const DEFAULT_WA_TEMPLATE = `Kepada Yth. Bapak/Ibu/Saudara/i [nama],

Tanpa mengurangi rasa hormat, kami mengundang Anda untuk hadir pada acara pernikahan kami:
[mempelai]

Detail & Konfirmasi Kehadiran dapat diakses pada link undangan berikut:
[link]

Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan untuk hadir dan memberikan doa restu.

Terima kasih.`;

export const formatWaMessage = (template, { guestName, url, groomName, brideName, date }) => {
  const cleanTemplate = (template && template.trim()) ? template : DEFAULT_WA_TEMPLATE;
  const groomFirst = groomName?.split(',')[0]?.trim() || 'Mempelai Pria';
  const brideFirst = brideName?.split(',')[0]?.trim() || 'Mempelai Wanita';
  const coupleName = `${groomFirst} & ${brideFirst}`;

  let result = cleanTemplate
    .replace(/\[nama\]/gi, guestName || '')
    .replace(/\{nama\}/gi, guestName || '')
    .replace(/\[mempelai\]/gi, coupleName)
    .replace(/\{mempelai\}/gi, coupleName)
    .replace(/\[link\]/gi, url)
    .replace(/\{link\}/gi, url)
    .replace(/\[tanggal\]/gi, date || '')
    .replace(/\{tanggal\}/gi, date || '');

  // Jika tag [link] tidak sengaja terhapus, otomatis tambahkan link di akhir agar tidak tertinggal
  if (!cleanTemplate.toLowerCase().includes('[link]') && !cleanTemplate.toLowerCase().includes('{link}')) {
    result += `\n\nLink Undangan:\n${url}`;
  }

  return result;
};

export default function AdminPanel({ currentEventSlug, isClientMode, onClose, onOpenScanner, onSwitchEvent, onLogout }) {
  const [eventsMap, setEventsMap] = useState({});
  const [selectedSlug, setSelectedSlug] = useState(currentEventSlug || '');
  const [activeTab, setActiveTab] = useState('guests');
  const [settings, setSettingsState] = useState(null);
  const [guests, setGuests] = useState([]);
  const [newGuestName, setNewGuestName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState('all');
  const [sortBy, setSortBy] = useState('rsvp');
  const [exportFeedback, setExportFeedback] = useState(null);
  const [copiedSlug, setCopiedSlug] = useState(null);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [waTemplateText, setWaTemplateText] = useState(DEFAULT_WA_TEMPLATE);
  const [waSaveFeedback, setWaSaveFeedback] = useState(null);
  const [copiedPreview, setCopiedPreview] = useState(false);

  // Password Management States
  const [showEventPass, setShowEventPass] = useState(false);
  const [showMasterPass, setShowMasterPass] = useState(false);
  const [masterPassInput, setMasterPassInput] = useState('');
  const [masterPassFeedback, setMasterPassFeedback] = useState(null);

  // New Event Form State
  const [newEventData, setNewEventData] = useState({
    event_slug: '',
    package_type: 'biasa',
    groom_name: '',
    bride_name: '',
    akad_date: '2026-09-20',
    client_password: ''
  });

  useEffect(() => {
    loadAllEventsData();
    setMasterPassInput(getMasterPassword());
    syncMasterPassword().then((pass) => setMasterPassInput(pass));
  }, []);

  useEffect(() => {
    if (settings) {
      setWaTemplateText(settings.wa_template || DEFAULT_WA_TEMPLATE);
    }
  }, [settings?.wa_template, selectedSlug]);

  const loadAllEventsData = async () => {
    const allEvts = await getAllEvents();
    setEventsMap(allEvts);
    const availableSlugs = Object.keys(allEvts);

    if (availableSlugs.length === 0) {
      setActiveTab('new_event');
      setSelectedSlug('');
      setSettingsState(null);
      setGuests([]);
    } else {
      const active = (selectedSlug && allEvts[selectedSlug]) ? selectedSlug : availableSlugs[0];
      setSelectedSlug(active);
      loadEventSpecificData(active);
    }
  };

  const handleSelectEvent = (slug) => {
    if (slug === 'new') {
      setActiveTab('new_event');
    } else {
      setSelectedSlug(slug);
      setActiveTab('guests');
      loadEventSpecificData(slug);
      if (onSwitchEvent) onSwitchEvent(slug);
    }
  };

  const loadEventSpecificData = async (slug) => {
    if (!slug) return;
    const setRes = await getWeddingSettings(slug);
    const guestRes = await getGuestsByEvent(slug);
    setSettingsState(setRes);
    setGuests(guestRes);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!selectedSlug) return;
    setIsSaving(true);
    const updated = await saveWeddingSettings(selectedSlug, settings);
    setIsSaving(false);
    // ★ Langsung update state React
    setEventsMap((prev) => ({ ...prev, [selectedSlug]: updated }));
    setSettingsState(updated);
    alert(`Pengaturan acara "${settings.groom_name} & ${settings.bride_name}" berhasil disimpan!`);
  };

  const handleUploadPhoto = async (e, field) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64 = await compressImageFileToBase64(file);
      setSettingsState((prev) => ({ ...prev, [field]: base64 }));
    } catch (err) {
      alert('Gagal memproses foto: ' + err.message);
    }
  };

  const handleCreateNewEvent = async (e) => {
    e.preventDefault();
    if (!newEventData.groom_name || !newEventData.bride_name) return;

    const created = await createNewEvent(newEventData);

    // ★ Langsung update state React tanpa menunggu re-fetch async
    setEventsMap((prev) => ({ ...prev, [created.event_slug]: created }));
    setSelectedSlug(created.event_slug);
    setSettingsState(created);
    setGuests([]);
    setActiveTab('guests');
    setNewEventData({ event_slug: '', package_type: 'biasa', groom_name: '', bride_name: '', akad_date: '2026-09-20', client_password: '' });
    if (onSwitchEvent) onSwitchEvent(created.event_slug);
    alert(`Acara "${created.groom_name} & ${created.bride_name}" berhasil dibuat!`);
  };

  const handleDeleteEvent = async () => {
    if (!selectedSlug) return;
    const isConfirmed = window.confirm(
      `APAKAH ANDA YAKIN?\n\nIni akan menghapus seluruh data acara "${settings?.groom_name || ''} & ${settings?.bride_name || ''}" beserta semua data tamu, RSVP, dan voucher makan.\n\nTindakan ini tidak dapat dibatalkan!`
    );
    if (!isConfirmed) return;

    await deleteEvent(selectedSlug);
    alert('Acara berhasil dihapus!');

    const allEvts = await getAllEvents();
    setEventsMap(allEvts);
    const availableSlugs = Object.keys(allEvts);

    if (availableSlugs.length === 0) {
      setSelectedSlug('');
      setSettingsState(null);
      setGuests([]);
      setActiveTab('new_event');
      if (onSwitchEvent) onSwitchEvent('');
    } else {
      const nextActive = availableSlugs[0];
      setSelectedSlug(nextActive);
      loadEventSpecificData(nextActive);
      if (onSwitchEvent) onSwitchEvent(nextActive);
    }
  };

  const handleAddGuest = async (e) => {
    e.preventDefault();
    if (!newGuestName.trim() || !selectedSlug) return;

    const added = await addOrUpdateGuest(selectedSlug, {
      name: newGuestName.trim(),
      status: 'pending',
      marital_status: 'single',
      wishes: ''
    });

    setGuests((prev) => {
      const existsIdx = prev.findIndex((g) => g.id === added.id || g.slug === added.slug);
      if (existsIdx >= 0) {
        return prev.map((g, i) => (i === existsIdx ? added : g));
      }
      return [added, ...prev];
    });
    setNewGuestName('');
  };

  const handleDeleteGuest = async (id) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus tamu ini?')) {
      await deleteGuest(id);
      setGuests(guests.filter((g) => g.id !== id));
    }
  };

  const handleToggleCheckIn = async (guest) => {
    if (guest.checkin) {
      if (window.confirm(`Batalkan check-in buku tamu untuk "${guest.name}"?`)) {
        await undoCheckInGuest(guest.id);
        setGuests(guests.map((g) => g.id === guest.id ? { ...g, checkin: false, checkin_at: null } : g));
      }
    } else {
      const updated = await checkInGuest(guest.id);
      if (updated) {
        setGuests(guests.map((g) => g.id === guest.id ? { ...g, checkin: true, checkin_at: new Date().toISOString(), status: 'hadir' } : g));
      }
    }
  };

  const handleToggleRedeem = async (guest) => {
    if (!guest.food_redeemed) {
      const updated = await redeemFoodVoucher(guest.id);
      if (updated) {
        setGuests(guests.map((g) => g.id === guest.id ? { ...g, food_redeemed: true, redeemed_at: new Date().toISOString() } : g));
      }
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  const handleSaveWaTemplate = async (e) => {
    if (e) e.preventDefault();
    if (!selectedSlug) return;
    setIsSaving(true);
    const updated = await saveWeddingSettings(selectedSlug, {
      ...settings,
      wa_template: waTemplateText
    });
    setIsSaving(false);
    setEventsMap((prev) => ({ ...prev, [selectedSlug]: updated }));
    setSettingsState(updated);
    setWaSaveFeedback('✓ Template pesan WhatsApp berhasil disimpan!');
    setTimeout(() => setWaSaveFeedback(null), 3500);
  };

  const handleResetWaTemplate = () => {
    if (window.confirm('Kembalikan template pesan WhatsApp ke teks standar default?')) {
      setWaTemplateText(DEFAULT_WA_TEMPLATE);
    }
  };

  const handleInsertTag = (tag) => {
    setWaTemplateText((prev) => (prev ? `${prev} ${tag}` : tag));
  };

  const copyInvitationLink = (guest) => {
    const baseUrl = window.location.origin + window.location.pathname;
    const url = `${baseUrl}?event=${selectedSlug}&to=${encodeURIComponent(guest.name)}`;
    const text = formatWaMessage(settings?.wa_template, {
      guestName: guest.name,
      url,
      groomName: settings?.groom_name,
      brideName: settings?.bride_name,
      date: settings?.akad_date ? formatDate(settings.akad_date) : ''
    });

    navigator.clipboard.writeText(text);
    setCopiedSlug(guest.slug);
    setTimeout(() => setCopiedSlug(null), 2500);
  };

  const copyClientAdminLink = () => {
    if (!selectedSlug) return;
    const baseUrl = window.location.origin + window.location.pathname;
    const url = `${baseUrl}?event=${selectedSlug}&client=true`;
    navigator.clipboard.writeText(url);
    setCopiedAdminLink(true);
    setTimeout(() => setCopiedAdminLink(false), 2500);
  };

  const getRsvpPriority = (status) => {
    if (status === 'hadir') return 1;
    if (status === 'tidak_hadir') return 3;
    return 2; // pending / belum konfirmasi
  };

  const isIntimate = settings?.package_type === 'intimate';

  const handleExportExcel = () => {
    if (!guests || guests.length === 0) {
      alert('Belum ada data tamu di acara ini untuk diekspor!');
      return;
    }

    // Urutkan RSVP dari yang bisa hadir (1) -> belum konfirmasi (2) -> tidak bisa hadir (3)
    const sortedForExport = [...guests].sort((a, b) => {
      const pA = getRsvpPriority(a.status);
      const pB = getRsvpPriority(b.status);
      if (pA !== pB) return pA - pB;
      return (a.name || '').localeCompare(b.name || '', 'id');
    });

    const baseUrl = window.location.origin + window.location.pathname;

    const dataRows = sortedForExport.map((g, index) => {
      let rsvpLabel = 'Belum Konfirmasi';
      if (g.status === 'hadir') rsvpLabel = 'Hadir';
      else if (g.status === 'tidak_hadir') rsvpLabel = 'Tidak Hadir';

      const maritalLabel = g.marital_status === 'married' ? 'Menikah' : 'Single';
      const quota = g.food_quota || (g.marital_status === 'married' ? 2 : 1);
      const foodStatusLabel = g.food_redeemed ? 'Sudah Ditukarkan' : 'Belum Ditukarkan';
      const checkinLabel = g.checkin ? 'Sudah Check-in Hadir' : 'Belum Check-in';
      const checkinTime = g.checkin_at ? new Date(g.checkin_at).toLocaleTimeString('id-ID') : '-';
      const invitationUrl = `${baseUrl}?event=${selectedSlug}&to=${encodeURIComponent(g.name)}`;

      if (isIntimate) {
        return {
          'No': index + 1,
          'Nama Tamu': g.name || '-',
          'Status RSVP': rsvpLabel,
          'Status Pernikahan': maritalLabel,
          'Kuota Makan (Porsi)': quota,
          'Status Kupon Makan': foodStatusLabel,
          'Kode QR Voucher': g.qr_code_str || '-',
          'Ucapan & Doa': g.wishes || '-',
          'Link Undangan Tamu': invitationUrl
        };
      }

      return {
        'No': index + 1,
        'Nama Tamu': g.name || '-',
        'Status RSVP': rsvpLabel,
        'Status Buku Tamu': checkinLabel,
        'Waktu Check-in': checkinTime,
        'Kapasitas': maritalLabel === 'Menikah' ? '2 Orang (Pasangan)' : '1 Orang',
        'Kode QR Tamu': g.qr_code_str || '-',
        'Ucapan & Doa': g.wishes || '-',
        'Link Undangan Tamu': invitationUrl
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataRows);

    // Atur lebar kolom agar proporsional dan mudah dibaca di Microsoft Excel
    worksheet['!cols'] = isIntimate ? [
      { wch: 6 },  // No
      { wch: 28 }, // Nama Tamu
      { wch: 20 }, // Status RSVP
      { wch: 18 }, // Status Pernikahan
      { wch: 22 }, // Kuota Makan (Porsi)
      { wch: 22 }, // Status Kupon Makan
      { wch: 20 }, // Kode QR
      { wch: 40 }, // Ucapan & Doa
      { wch: 55 }, // Link Undangan Tamu
    ] : [
      { wch: 6 },  // No
      { wch: 28 }, // Nama Tamu
      { wch: 20 }, // Status RSVP
      { wch: 24 }, // Status Buku Tamu
      { wch: 18 }, // Waktu Check-in
      { wch: 22 }, // Kapasitas
      { wch: 20 }, // Kode QR Tamu
      { wch: 40 }, // Ucapan & Doa
      { wch: 55 }, // Link Undangan Tamu
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Daftar Tamu (Urut RSVP)');

    // Sheet 2: Ringkasan statistik kehadiran
    const summaryRows = [
      { 'Kategori': 'Nama Acara', 'Keterangan': `${settings?.groom_name || ''} & ${settings?.bride_name || ''}` },
      { 'Kategori': 'Tipe Paket Acara', 'Keterangan': isIntimate ? 'Intimate (Hanya Akad & Kupon Makan)' : 'Biasa (Akad, Resepsi & Buku Tamu)' },
      { 'Kategori': 'Slug Acara', 'Keterangan': selectedSlug },
      { 'Kategori': 'Total Tamu Diundang', 'Keterangan': `${guests.length} Tamu` },
      { 'Kategori': 'Konfirmasi Bisa Hadir', 'Keterangan': `${guests.filter((g) => g.status === 'hadir').length} Tamu` },
      { 'Kategori': 'Belum Konfirmasi', 'Keterangan': `${guests.filter((g) => g.status !== 'hadir' && g.status !== 'tidak_hadir').length} Tamu` },
      { 'Kategori': 'Konfirmasi Tidak Hadir', 'Keterangan': `${guests.filter((g) => g.status === 'tidak_hadir').length} Tamu` },
      ...(isIntimate ? [
        { 'Kategori': 'Total Kuota Porsi Makan (Hadir)', 'Keterangan': `${totalQuota} Porsi` },
        { 'Kategori': 'Kupon Makan Telah Ditukarkan', 'Keterangan': `${totalRedeemed} Tamu` }
      ] : [
        { 'Kategori': 'Sudah Check-in Buku Tamu', 'Keterangan': `${checkedInCount} Tamu` },
        { 'Kategori': 'Belum Check-in di Lokasi', 'Keterangan': `${Math.max(0, guests.length - checkedInCount)} Tamu` }
      ]),
      { 'Kategori': 'Waktu Ekspor', 'Keterangan': new Date().toLocaleString('id-ID') }
    ];
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    summarySheet['!cols'] = [{ wch: 34 }, { wch: 44 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan RSVP');

    const cleanGroom = (settings?.groom_name || 'Groom').split(',')[0].trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '_');
    const cleanBride = (settings?.bride_name || 'Bride').split(',')[0].trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '_');
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `Daftar_Tamu_${cleanGroom}_${cleanBride}_${dateStr}.xlsx`;

    XLSX.writeFile(workbook, fileName);

    setExportFeedback(`✓ Berhasil mengunduh "${fileName}"!`);
    setTimeout(() => setExportFeedback(null), 4000);
  };

  const filteredGuests = guests
    .filter((g) => {
      const matchSearch = g.name.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchSearch) return false;
      if (rsvpFilter === 'all') return true;
      if (rsvpFilter === 'hadir') return g.status === 'hadir';
      if (rsvpFilter === 'tidak_hadir') return g.status === 'tidak_hadir';
      if (rsvpFilter === 'pending') return g.status !== 'hadir' && g.status !== 'tidak_hadir';
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'rsvp') {
        const diff = getRsvpPriority(a.status) - getRsvpPriority(b.status);
        if (diff !== 0) return diff;
        return (a.name || '').localeCompare(b.name || '', 'id');
      }
      if (sortBy === 'name') {
        return (a.name || '').localeCompare(b.name || '', 'id');
      }
      if (sortBy === 'newest') {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      }
      return 0;
    });

  const totalGuests = guests.length;
  const attendingCount = guests.filter((g) => g.status === 'hadir').length;
  const pendingCount = guests.filter((g) => g.status !== 'hadir' && g.status !== 'tidak_hadir').length;
  const notAttendingCount = guests.filter((g) => g.status === 'tidak_hadir').length;
  const totalQuota = guests
    .filter((g) => g.status === 'hadir')
    .reduce((acc, curr) => acc + (curr.food_quota || 1), 0);
  const totalRedeemed = guests.filter((g) => g.food_redeemed).length;
  const checkedInCount = guests.filter((g) => g.checkin).length;

  const availableSlugs = Object.keys(eventsMap);
  const groomTitle = settings?.groom_name?.split(',')[0] || '';
  const brideTitle = settings?.bride_name?.split(',')[0] || '';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md overflow-y-auto p-4 sm:p-6 text-slate-100 selection:bg-rosewood-500 selection:text-white">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* TOP HEADER DOCK */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-6 rounded-3xl border border-rosewood-300/30">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-rose-300">
                {isClientMode
                  ? `Manajemen Tamu — ${groomTitle} & ${brideTitle}`
                  : 'Dashboard Super Admin'}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${
                isSupabaseConfigured() 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              }`}>
                <Database className="w-3 h-3" />
                {isSupabaseConfigured() ? 'Supabase Connected' : 'Local Storage Mode'}
              </span>
            </div>

            {/* EVENT SELECTOR (SUPER ADMIN ONLY) */}
            {!isClientMode && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-xs text-slate-400 font-bold flex items-center gap-1">
                  <Layers className="w-4 h-4 text-rose-400" />
                  <span>Pilih Acara:</span>
                </span>
                <select
                  value={selectedSlug}
                  onChange={(e) => handleSelectEvent(e.target.value)}
                  className="px-4 py-2 rounded-xl bg-slate-950 border border-rosewood-400/40 text-rose-200 text-xs font-bold focus:outline-none focus:border-rose-400"
                >
                  {availableSlugs.length === 0 ? (
                    <option value="">-- Belum ada acara --</option>
                  ) : (
                    availableSlugs.map((slug) => {
                      const evt = eventsMap[slug];
                      return (
                        <option key={slug} value={slug}>
                          💒 {evt.groom_name?.split(',')[0]} & {evt.bride_name?.split(',')[0]} ({slug})
                        </option>
                      );
                    })
                  )}
                  <option value="new">➕ Buat Acara Undangan Baru...</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            {!isClientMode && selectedSlug && (
              <button
                onClick={copyClientAdminLink}
                className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 font-bold text-xs flex items-center gap-2 transition"
                title="Salin Link Kelola Khusus Klien"
              >
                {copiedAdminLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
                <span>{copiedAdminLink ? 'Link Klien Tersalin!' : 'Salin Link Klien'}</span>
              </button>
            )}

            <button
              onClick={onOpenScanner}
              className="py-2.5 px-4 rounded-xl bg-rosewood-500 hover:bg-rosewood-700 text-white font-bold text-xs flex items-center gap-2 shadow-lg transition"
            >
              <QrCode className="w-4 h-4" />
              <span>QR Scanner</span>
            </button>

            <button
              type="button"
              onClick={() => {
                logoutAdminSession();
                if (onLogout) {
                  onLogout();
                } else {
                  onClose();
                }
              }}
              className="py-2.5 px-3.5 sm:px-4 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-800/60 font-bold text-xs flex items-center gap-1.5 transition shadow-sm"
              title="Kunci / Keluar dari Panel Admin"
            >
              <Lock className="w-3.5 h-3.5 text-rose-400" />
              <span>Kunci Admin</span>
            </button>

            <button
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition"
            >
              Tutup
            </button>
          </div>
        </div>

        {/* TAB NAVIGATION */}
        <div className="flex border-b border-slate-800">
          <button
            onClick={() => setActiveTab('guests')}
            className={`py-3 px-6 text-sm font-semibold border-b-2 flex items-center gap-2 transition ${
              activeTab === 'guests'
                ? 'border-rosewood-500 text-rose-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Manajemen Tamu ({totalGuests})</span>
          </button>

          {/* TAB EDIT TEKS WA - DAPAT DIAKSES OLEH CLIENT & ADMIN */}
          <button
            onClick={() => setActiveTab('wa_template')}
            className={`py-3 px-6 text-sm font-semibold border-b-2 flex items-center gap-2 transition ${
              activeTab === 'wa_template'
                ? 'border-rosewood-500 text-rose-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            <span>Edit Teks WhatsApp</span>
          </button>

          {!isClientMode && (
            <>
              <button
                onClick={() => setActiveTab('settings')}
                className={`py-3 px-6 text-sm font-semibold border-b-2 flex items-center gap-2 transition ${
                  activeTab === 'settings'
                    ? 'border-rosewood-500 text-rose-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Pengaturan & Password</span>
              </button>

              <button
                onClick={() => setActiveTab('new_event')}
                className={`py-3 px-6 text-sm font-semibold border-b-2 flex items-center gap-2 transition ${
                  activeTab === 'new_event'
                    ? 'border-rosewood-500 text-rose-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>➕ Buat Acara Baru</span>
              </button>
            </>
          )}
        </div>

        {/* EMPTY STATE IF NO EVENTS EXIST YET */}
        {availableSlugs.length === 0 && activeTab !== 'new_event' && activeTab !== 'settings' && (
          <div className="bg-slate-900 p-8 rounded-3xl border border-slate-800 text-center space-y-4">
            <Heart className="w-12 h-12 text-rosewood-400 mx-auto animate-pulse" />
            <h3 className="text-lg font-serif font-bold text-rose-300">Belum Ada Acara Pernikahan</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Silakan buat acara pernikahan baru terlebih dahulu untuk mulai menambahkan tamu dan mengatur acara.
            </p>
            <button
              onClick={() => setActiveTab('new_event')}
              className="py-3 px-6 rounded-xl bg-rosewood-500 hover:bg-rosewood-700 text-white font-bold text-xs inline-flex items-center gap-2 transition shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Acara Pertama Sekarang</span>
            </button>
          </div>
        )}

        {/* TAB 2 (TANPA ACARA): PENGATURAN PASSWORD ADMIN GLOBAL */}
        {!isClientMode && availableSlugs.length === 0 && activeTab === 'settings' && (
          <div className="bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-800 space-y-6 max-w-xl mx-auto">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-xl font-serif font-bold text-rose-300 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                <span>Pengaturan Password Admin</span>
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Ubah password untuk masuk ke Panel Super Admin (?admin=true) tanpa harus membuat acara terlebih dahulu.
              </p>
            </div>

            <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>Password Admin (Super Admin)</span>
                </span>
                <span className="text-[10px] text-amber-400/90 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">Global</span>
              </div>
              <div className="relative">
                <input
                  type={showMasterPass ? 'text' : 'password'}
                  placeholder="Masukkan password admin baru..."
                  value={masterPassInput}
                  onChange={(e) => setMasterPassInput(e.target.value)}
                  className="w-full px-3 py-2.5 pr-10 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 font-sans focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowMasterPass(!showMasterPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                  title={showMasterPass ? 'Sembunyikan' : 'Tampilkan'}
                >
                  {showMasterPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (!masterPassInput.trim()) {
                      alert('Password admin tidak boleh kosong!');
                      return;
                    }
                    const res = await setMasterPassword(masterPassInput.trim());
                    if (isSupabaseConfigured() && !res.dbSaved) {
                      alert('⚠️ Password tersimpan di perangkat ini, namun gagal tersinkron ke database Supabase.');
                    }
                    setMasterPassFeedback(
                      res.dbSaved || !isSupabaseConfigured()
                        ? '✓ Password Admin berhasil diperbarui!'
                        : '⚠️ Tersimpan lokal (gagal sync DB)'
                    );
                    setTimeout(() => setMasterPassFeedback(null), 4000);
                  }}
                  className="py-2 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan Password Admin</span>
                </button>
                {masterPassFeedback && (
                  <span className="text-xs text-emerald-400 font-semibold animate-fade-in">{masterPassFeedback}</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: GUEST MANAGEMENT */}
        {availableSlugs.length > 0 && activeTab === 'guests' && (
          <div className="space-y-6">
            {/* Stats Overview */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
                <div className="text-xs text-slate-400">Total Tamu Diundang</div>
                <div className="text-2xl font-bold font-serif text-slate-100">{totalGuests}</div>
              </div>
              <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
                <div className="text-xs text-slate-400">Konfirmasi Hadir</div>
                <div className="text-2xl font-bold font-serif text-emerald-400">{attendingCount}</div>
              </div>
              {isIntimate ? (
                <>
                  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Total Kuota Porsi</div>
                    <div className="text-2xl font-bold font-serif text-amber-300">{totalQuota} Porsi</div>
                  </div>
                  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Voucher Ditukarkan</div>
                    <div className="text-2xl font-bold font-serif text-rose-400">{totalRedeemed} Tamu</div>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Check-in Buku Tamu</div>
                    <div className="text-2xl font-bold font-serif text-emerald-300">{checkedInCount} Hadir</div>
                  </div>
                  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Belum Check-in</div>
                    <div className="text-2xl font-bold font-serif text-slate-400">{Math.max(0, totalGuests - checkedInCount)} Tamu</div>
                  </div>
                </>
              )}
            </div>

            {/* Add Guest Form */}
            <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800">
              <form onSubmit={handleAddGuest} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  placeholder={`Masukkan Nama Tamu Baru...`}
                  className="flex-1 px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-400 text-xs"
                />
                <button
                  type="submit"
                  className="py-3 px-6 rounded-xl bg-rosewood-500 hover:bg-rosewood-700 text-white font-bold text-xs flex items-center justify-center gap-2 shrink-0 transition shadow-md"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Tamu</span>
                </button>
              </form>
            </div>

            {/* Search, Filter & Export Controls */}
            <div className="space-y-3">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                {/* Search Bar */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama tamu..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 placeholder-slate-500 text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>

                {/* Filter, Sort & Export Actions */}
                <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                  {/* RSVP Filter Dropdown */}
                  <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1">
                    <Filter className="w-3.5 h-3.5 text-rosewood-400 shrink-0" />
                    <select
                      value={rsvpFilter}
                      onChange={(e) => setRsvpFilter(e.target.value)}
                      className="bg-transparent text-slate-300 text-xs font-medium focus:outline-none cursor-pointer py-1.5"
                      title="Filter berdasarkan status RSVP"
                    >
                      <option value="all" className="bg-slate-900">Semua RSVP ({totalGuests})</option>
                      <option value="hadir" className="bg-slate-900">✓ Bisa Hadir ({attendingCount})</option>
                      <option value="pending" className="bg-slate-900">⏳ Belum Konfirmasi ({pendingCount})</option>
                      <option value="tidak_hadir" className="bg-slate-900">× Tidak Bisa Hadir ({notAttendingCount})</option>
                    </select>
                  </div>

                  {/* Sort Order Dropdown */}
                  <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1">
                    <ArrowUpDown className="w-3.5 h-3.5 text-rosewood-400 shrink-0" />
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className="bg-transparent text-slate-300 text-xs font-medium focus:outline-none cursor-pointer py-1.5"
                      title="Urutkan tampilan daftar tamu"
                    >
                      <option value="rsvp" className="bg-slate-900">Urut RSVP (Hadir → Tidak Hadir)</option>
                      <option value="name" className="bg-slate-900">Urut Nama (A-Z)</option>
                      <option value="newest" className="bg-slate-900">Urut Tamu Terbaru</option>
                    </select>
                  </div>

                  {/* Ekspor ke Excel Button */}
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    disabled={guests.length === 0}
                    className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-950/40 shrink-0"
                    title="Ekspor seluruh data tamu ke Excel (.xlsx) diurutkan dari yang bisa hadir sampai yang tidak bisa hadir"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
                    <span>Ekspor ke Excel</span>
                  </button>

                  {/* Edit Template WA Shortcut Button */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('wa_template')}
                    className="py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-emerald-300 border border-slate-700 font-semibold text-xs flex items-center justify-center gap-2 transition shrink-0"
                    title="Edit teks undangan yang disalin ke WhatsApp"
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-400" />
                    <span>Edit Template WA</span>
                  </button>
                </div>
              </div>

              {/* Export Success Feedback Toast */}
              {exportFeedback && (
                <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>{exportFeedback}</span>
                </div>
              )}
            </div>

            {/* Guests Table */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950 text-rose-300 uppercase tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-4">Nama Tamu</th>
                    <th className="p-4">Status RSVP</th>
                    {isIntimate ? (
                      <>
                        <th className="p-4">Pernikahan</th>
                        <th className="p-4">Kuota Makan</th>
                        <th className="p-4">Status Makan</th>
                      </>
                    ) : (
                      <>
                        <th className="p-4">Buku Tamu (Check-in)</th>
                        <th className="p-4">Kapasitas</th>
                        <th className="p-4">Ucapan Tamu</th>
                      </>
                    )}
                    <th className="p-4 text-right">Aksi & Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredGuests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500 italic">
                        Belum ada tamu di acara ini. Tambahkan tamu pertama di atas!
                      </td>
                    </tr>
                  ) : (
                    filteredGuests.map((guest) => (
                      <tr key={guest.id} className="hover:bg-slate-800/40 transition">
                        <td className="p-4 font-semibold text-slate-100">
                          {guest.name}
                        </td>
                        <td className="p-4">
                          {guest.status === 'hadir' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              ✓ Hadir
                            </span>
                          ) : guest.status === 'tidak_hadir' ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              × Tidak Hadir
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
                              Belum Konfirmasi
                            </span>
                          )}
                        </td>

                        {isIntimate ? (
                          <>
                            <td className="p-4 capitalize">
                              {guest.marital_status === 'married' ? 'Menikah' : 'Single'}
                            </td>
                            <td className="p-4 font-bold text-amber-300">
                              {guest.food_quota || 1} Porsi
                            </td>
                            <td className="p-4">
                              {guest.food_redeemed ? (
                                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Sudah Ditukarkan
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleToggleRedeem(guest)}
                                  className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 transition flex items-center gap-1"
                                >
                                  <Utensils className="w-3 h-3" />
                                  <span>Tukarkan Makan</span>
                                </button>
                              )}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="p-4">
                              {guest.checkin ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold flex items-center gap-1 text-[11px]">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                    <span>Hadir {guest.checkin_at ? new Date(guest.checkin_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCheckIn(guest)}
                                    className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition"
                                    title="Batalkan Check-in"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleToggleCheckIn(guest)}
                                  className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold flex items-center gap-1 transition"
                                >
                                  <UserCheck className="w-3 h-3" />
                                  <span>Check-in Hadir</span>
                                </button>
                              )}
                            </td>
                            <td className="p-4">
                              <span className="text-slate-300">
                                {guest.marital_status === 'married' ? '2 Orang (Pasangan)' : '1 Orang'}
                              </span>
                            </td>
                            <td className="p-4 max-w-[200px] truncate text-slate-400 text-[11px]" title={guest.wishes || ''}>
                              {guest.wishes ? `"${guest.wishes}"` : '-'}
                            </td>
                          </>
                        )}

                        <td className="p-4 text-right space-x-2">
                          <button
                            onClick={() => copyInvitationLink(guest)}
                            className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 font-semibold inline-flex items-center gap-1 transition"
                          >
                            {copiedSlug === guest.slug ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Tersalin!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Salin WA</span>
                              </>
                            )}
                          </button>

                          <button
                            onClick={() => handleDeleteGuest(guest.id)}
                            className="py-1.5 px-2.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800 transition"
                            title="Hapus Tamu"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB EDIT TEMPLATE PESAN WHATSAPP (CLIENT & ADMIN) */}
        {availableSlugs.length > 0 && activeTab === 'wa_template' && settings && (
          <div className="bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-800 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-4 gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-serif font-bold text-slate-100">
                    Kustomisasi Template Pesan WhatsApp
                  </h2>
                </div>
                <p className="text-xs text-slate-400">
                  Ubah teks undangan yang disalin secara otomatis saat Anda menekan tombol <strong className="text-slate-200">"Salin WA"</strong> pada daftar tamu.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetWaTemplate}
                  className="py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs flex items-center gap-1.5 transition border border-slate-700"
                  title="Kembalikan ke template teks bawaan sistem"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                  <span>Reset Default</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveWaTemplate}
                  disabled={isSaving}
                  className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-lg shadow-emerald-950/40 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5 text-white" />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Template'}</span>
                </button>
              </div>
            </div>

            {/* FEEDBACK TOAST */}
            {waSaveFeedback && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs flex items-center gap-2 animate-fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{waSaveFeedback}</span>
              </div>
            )}

            {/* TAG SELECTORS */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                <Sparkles className="w-4 h-4 text-rose-400" />
                <span>Tag Dinamis (Klik untuk menyisipkan ke dalam template):</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Kata dalam kurung siku akan digantikan secara otomatis dengan data masing-masing tamu saat disalin.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleInsertTag('[nama]')}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-rose-300 border border-rose-500/30 text-xs font-mono font-semibold transition active:scale-95 flex items-center gap-1.5"
                  title="Akan diganti dengan nama tamu undangan"
                >
                  <span className="text-emerald-400 font-bold">+</span>
                  <span>[nama]</span>
                  <span className="text-[10px] text-slate-400 font-sans font-normal">(Nama Tamu)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertTag('[link]')}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-rose-300 border border-rose-500/30 text-xs font-mono font-semibold transition active:scale-95 flex items-center gap-1.5"
                  title="Akan diganti dengan tautan website undangan unik tamu"
                >
                  <span className="text-emerald-400 font-bold">+</span>
                  <span>[link]</span>
                  <span className="text-[10px] text-slate-400 font-sans font-normal">(Tautan Undangan)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertTag('[mempelai]')}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-rose-300 border border-rose-500/30 text-xs font-mono font-semibold transition active:scale-95 flex items-center gap-1.5"
                  title="Akan diganti dengan nama kedua mempelai"
                >
                  <span className="text-emerald-400 font-bold">+</span>
                  <span>[mempelai]</span>
                  <span className="text-[10px] text-slate-400 font-sans font-normal">(Nama Mempelai)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertTag('[tanggal]')}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-rose-300 border border-rose-500/30 text-xs font-mono font-semibold transition active:scale-95 flex items-center gap-1.5"
                  title="Akan diganti dengan tanggal acara"
                >
                  <span className="text-emerald-400 font-bold">+</span>
                  <span>[tanggal]</span>
                  <span className="text-[10px] text-slate-400 font-sans font-normal">(Tanggal Acara)</span>
                </button>
              </div>
            </div>

            {/* TWO COLUMNS: TEXTAREA EDITOR & WHATSAPP CHAT PREVIEW */}
            <div className="grid lg:grid-cols-2 gap-6 items-start">
              {/* KOLOM KIRI: TEXT EDITOR */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <span>Editor Teks Pesan</span>
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {waTemplateText.length} karakter
                  </span>
                </div>
                <textarea
                  rows={13}
                  value={waTemplateText}
                  onChange={(e) => setWaTemplateText(e.target.value)}
                  placeholder="Ketik template pesan undangan di sini..."
                  className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-slate-100 text-xs leading-relaxed font-sans focus:outline-none focus:border-rose-400 resize-y shadow-inner"
                />
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 text-[11px] text-slate-400 leading-relaxed space-y-1">
                  <p className="text-slate-300 font-semibold flex items-center gap-1">
                    <span>💡 Tips Format Teks WhatsApp:</span>
                  </p>
                  <p>• Gunakan <code className="text-rose-300 bg-slate-900 px-1 py-0.5 rounded">*teks*</code> untuk teks tebal (bold)</p>
                  <p>• Gunakan <code className="text-rose-300 bg-slate-900 px-1 py-0.5 rounded">_teks_</code> untuk teks miring (italic)</p>
                  <p>• Pastikan tag <code className="text-emerald-400 bg-slate-900 px-1 py-0.5 rounded">[nama]</code> dan <code className="text-emerald-400 bg-slate-900 px-1 py-0.5 rounded">[link]</code> ada di dalam teks agar pesan personal tamu terisi otomatis.</p>
                </div>
              </div>

              {/* KOLOM KANAN: LIVE WHATSAPP CHAT SIMULATION */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                    <span>Pratinjau Tampilan Pesan WhatsApp</span>
                  </label>
                  <span className="text-[10px] text-slate-500 bg-slate-950 px-2 py-0.5 rounded-full border border-slate-800">
                    Simulasi Tamu: "Bpk. Budi & Keluarga"
                  </span>
                </div>

                {/* WHATSAPP PHONE MOCKUP CARD */}
                {(() => {
                  const sampleGuestName = 'Bpk. Budi & Keluarga';
                  const sampleUrl = `${window.location.origin}${window.location.pathname}?event=${selectedSlug || 'acara'}&to=${encodeURIComponent(sampleGuestName)}`;
                  const previewMessage = formatWaMessage(waTemplateText, {
                    guestName: sampleGuestName,
                    url: sampleUrl,
                    groomName: settings?.groom_name || 'Fauzi Pratama',
                    brideName: settings?.bride_name || 'Nadiah Rahmawati',
                    date: settings?.akad_date ? formatDate(settings.akad_date) : 'Sabtu, 20 September 2026'
                  });

                  return (
                    <div className="rounded-2xl border border-slate-800 overflow-hidden shadow-2xl bg-[#0b141a]">
                      {/* WhatsApp Top Header Bar */}
                      <div className="bg-[#1f2c34] px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-emerald-600 flex items-center justify-center text-white text-xs font-bold">
                            B
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-200">Bpk. Budi & Keluarga</div>
                            <div className="text-[10px] text-emerald-400">Online</div>
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                          <span>Pratinjau Langsung</span>
                        </div>
                      </div>

                      {/* Chat Wallpaper Area */}
                      <div className="p-4 sm:p-5 min-h-[280px] bg-[#0b141a] flex flex-col justify-end">
                        {/* Outgoing Message Bubble */}
                        <div className="self-end max-w-[92%] sm:max-w-[85%] bg-[#005c4b] text-slate-100 rounded-2xl rounded-tr-none p-3.5 shadow-md space-y-2 border border-emerald-900/40">
                          <div className="text-xs leading-relaxed whitespace-pre-wrap break-words font-sans text-slate-100">
                            {previewMessage}
                          </div>
                          <div className="flex items-center justify-end gap-1 text-[10px] text-emerald-200/70 pt-1">
                            <span>12:00</span>
                            <span className="text-emerald-300 font-bold">✓✓</span>
                          </div>
                        </div>
                      </div>

                      {/* Footer Action */}
                      <div className="bg-[#1f2c34] px-4 py-3 border-t border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          Ini adalah pratinjau teks yang akan tersalin ke clipboard.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(previewMessage);
                            setCopiedPreview(true);
                            setTimeout(() => setCopiedPreview(false), 2500);
                          }}
                          className="py-1.5 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 active:scale-95 text-white text-[11px] font-semibold flex items-center gap-1.5 transition shrink-0"
                        >
                          {copiedPreview ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-200" />
                              <span>Pesan Tersalin!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Tes Salin Teks Ini</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleSaveWaTemplate}
                disabled={isSaving}
                className="py-3 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs flex items-center gap-2 transition shadow-lg shadow-emerald-950/40 disabled:opacity-50"
              >
                <Save className="w-4 h-4 text-white" />
                <span>{isSaving ? 'Menyimpan ke Database...' : 'Simpan Seluruh Perubahan Template'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: SETTINGS FORM */}
        {!isClientMode && availableSlugs.length > 0 && activeTab === 'settings' && settings && (
          <form onSubmit={handleSaveSettings} className="bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-800 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-3 gap-2">
              <h2 className="text-xl font-serif font-bold text-rose-300">
                Pengaturan Acara ({selectedSlug})
              </h2>
              <span className={`self-start sm:self-auto px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                settings.package_type === 'intimate'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-rosewood-500/20 text-rose-300 border border-rose-500/40'
              }`}>
                {settings.package_type === 'intimate' ? '⭐ Paket Intimate' : '💒 Paket Biasa (Reguler)'}
              </span>
            </div>

            {/* PILIHAN TIPE ACARA (INTIMATE VS BIASA) */}
            <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
              <div>
                <label className="text-xs text-rose-300 font-bold block mb-1">
                  Pilihan Tipe Acara / Format Pernikahan:
                </label>
                <p className="text-[11px] text-slate-400">
                  Tentukan tipe acara pernikahan Anda. Opsi ini menentukan rangkaian acara yang ditampilkan dan fungsi kode QR bagi para tamu.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                {/* Opsi Intimate */}
                <div
                  onClick={() => setSettingsState({ ...settings, package_type: 'intimate' })}
                  className={`p-4 rounded-2xl border cursor-pointer transition relative flex flex-col justify-between ${
                    settings.package_type === 'intimate'
                      ? 'bg-amber-950/30 border-amber-500/80 ring-1 ring-amber-500 shadow-lg shadow-amber-950/50'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-400'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`p-2 rounded-xl ${
                          settings.package_type === 'intimate' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-400'
                        }`}>
                          <Utensils className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-serif font-bold text-sm text-slate-100">Intimate Wedding</h4>
                          <span className="text-[10px] text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-full font-semibold">
                            Hanya Akad Saja
                          </span>
                        </div>
                      </div>
                      <input
                        type="radio"
                        name="package_type"
                        checked={settings.package_type === 'intimate'}
                        onChange={() => setSettingsState({ ...settings, package_type: 'intimate' })}
                        className="accent-amber-500 w-4 h-4 cursor-pointer"
                      />
                    </div>
                    <ul className="text-[11px] text-slate-300 space-y-1 pt-1 list-disc list-inside">
                      <li>Hanya menampilkan prosesi <strong>Akad Nikah</strong> saja</li>
                      <li>Kode QR tamu berfungsi sebagai <strong>Voucher Penukaran Makan</strong></li>
                      <li>Cocok untuk acara hangat, syukuran, & keluarga dekat</li>
                    </ul>
                  </div>
                </div>

                {/* Opsi Biasa */}
                <div
                  onClick={() => setSettingsState({ ...settings, package_type: 'biasa' })}
                  className={`p-4 rounded-2xl border cursor-pointer transition relative flex flex-col justify-between ${
                    settings.package_type !== 'intimate'
                      ? 'bg-rosewood-950/30 border-rose-500/80 ring-1 ring-rose-500 shadow-lg shadow-rose-950/50'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-400'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`p-2 rounded-xl ${
                          settings.package_type !== 'intimate' ? 'bg-rosewood-500/20 text-rose-300' : 'bg-slate-800 text-slate-400'
                        }`}>
                          <BookOpen className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-serif font-bold text-sm text-slate-100">Pernikahan Biasa (Reguler)</h4>
                          <span className="text-[10px] text-rose-300 bg-rosewood-500/20 px-2 py-0.5 rounded-full font-semibold">
                            Akad & Resepsi
                          </span>
                        </div>
                      </div>
                      <input
                        type="radio"
                        name="package_type"
                        checked={settings.package_type !== 'intimate'}
                        onChange={() => setSettingsState({ ...settings, package_type: 'biasa' })}
                        className="accent-rosewood-500 w-4 h-4 cursor-pointer"
                      />
                    </div>
                    <ul className="text-[11px] text-slate-300 space-y-1 pt-1 list-disc list-inside">
                      <li>Menampilkan <strong>Akad Nikah</strong> dan <strong>Resepsi</strong> lengkap</li>
                      <li>Kode QR tamu berfungsi untuk <strong>Scan Kehadiran / Buku Tamu (Guest Book)</strong></li>
                      <li>Cocok untuk resepsi pernikahan standar & umum</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-rose-300 text-sm font-bold">
                <Music className="w-4 h-4 text-rosewood-500" />
                <span>Link Musik YouTube / MP3</span>
              </div>
              <input
                type="text"
                value={settings.music_url || ''}
                onChange={(e) => setSettingsState({ ...settings, music_url: e.target.value })}
                placeholder="Paste link YouTube (misal: https://www.youtube.com/watch?v=...) atau link MP3..."
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
              />
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-rose-400">Data Mempelai Pria</h3>
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Nama Mempelai Pria & Gelar</label>
                  <input
                    type="text"
                    value={settings.groom_name || ''}
                    onChange={(e) => setSettingsState({ ...settings, groom_name: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Nama Orang Tua Mempelai Pria</label>
                  <input
                    type="text"
                    value={settings.groom_parents || ''}
                    onChange={(e) => setSettingsState({ ...settings, groom_parents: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Instagram Mempelai Pria (opsional)</label>
                  <input
                    type="text"
                    placeholder="Contoh: @fauzi.pratama"
                    value={settings.groom_instagram || ''}
                    onChange={(e) => setSettingsState({ ...settings, groom_instagram: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>

                {/* FOTO MEMPELAI PRIA */}
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-rose-300 font-bold flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-rosewood-400" />
                      <span>Foto Mempelai Pria (opsional)</span>
                    </label>
                    {settings.groom_photo && (
                      <button
                        type="button"
                        onClick={() => setSettingsState({ ...settings, groom_photo: '' })}
                        className="text-[10px] text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 font-semibold transition"
                      >
                        <X className="w-3 h-3" />
                        <span>Hapus (Pakai Inisial)</span>
                      </button>
                    )}
                  </div>

                  {/* Tombol Upload File Langsung */}
                  <div>
                    <label className="w-full cursor-pointer py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-rose-200 border border-slate-700/80 font-semibold text-xs flex items-center justify-center gap-2 transition shadow-sm">
                      <Upload className="w-3.5 h-3.5 text-rosewood-400" />
                      <span>Pilih Foto dari Galeri / Laptop</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadPhoto(e, 'groom_photo')}
                      />
                    </label>
                  </div>

                  {/* Atau Input URL Foto */}
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-400 block">Atau masukkan URL / Link Foto:</span>
                    <input
                      type="text"
                      placeholder="Paste link foto (Google Drive, Postimages, ImgBB, dsb)..."
                      value={settings.groom_photo || ''}
                      onChange={(e) => setSettingsState({ ...settings, groom_photo: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    *Jika menggunakan Google Drive, pastikan file disetel ke <em>"Siapa saja yang memiliki link"</em>. Atau gunakan tombol <strong>"Pilih Foto dari Galeri"</strong> di atas.
                  </p>

                  {/* Preview Foto */}
                  {settings.groom_photo && (
                    <div className="flex items-center gap-3 p-2.5 bg-slate-900/90 rounded-xl border border-slate-800">
                      <img
                        src={formatDirectImageUrl(settings.groom_photo)}
                        alt="Preview Pria"
                        className="w-12 h-12 rounded-full object-cover border-2 border-rosewood-400 shrink-0"
                        onError={(e) => {
                          e.currentTarget.src = '';
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <div className="text-[11px] text-slate-300">
                        <div className="font-semibold text-emerald-400 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Foto Terpasang
                        </div>
                        <div className="text-[10px] text-slate-400">Siap ditampilkan di undangan</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-rose-400">Data Mempelai Wanita</h3>
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Nama Mempelai Wanita & Gelar</label>
                  <input
                    type="text"
                    value={settings.bride_name || ''}
                    onChange={(e) => setSettingsState({ ...settings, bride_name: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Nama Orang Tua Mempelai Wanita</label>
                  <input
                    type="text"
                    value={settings.bride_parents || ''}
                    onChange={(e) => setSettingsState({ ...settings, bride_parents: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Instagram Mempelai Wanita (opsional)</label>
                  <input
                    type="text"
                    placeholder="Contoh: @nadiah.rahma"
                    value={settings.bride_instagram || ''}
                    onChange={(e) => setSettingsState({ ...settings, bride_instagram: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                  />
                </div>

                {/* FOTO MEMPELAI WANITA */}
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-rose-300 font-bold flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-rosewood-400" />
                      <span>Foto Mempelai Wanita (opsional)</span>
                    </label>
                    {settings.bride_photo && (
                      <button
                        type="button"
                        onClick={() => setSettingsState({ ...settings, bride_photo: '' })}
                        className="text-[10px] text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 font-semibold transition"
                      >
                        <X className="w-3 h-3" />
                        <span>Hapus (Pakai Inisial)</span>
                      </button>
                    )}
                  </div>

                  {/* Tombol Upload File Langsung */}
                  <div>
                    <label className="w-full cursor-pointer py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-rose-200 border border-slate-700/80 font-semibold text-xs flex items-center justify-center gap-2 transition shadow-sm">
                      <Upload className="w-3.5 h-3.5 text-rosewood-400" />
                      <span>Pilih Foto dari Galeri / Laptop</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadPhoto(e, 'bride_photo')}
                      />
                    </label>
                  </div>

                  {/* Atau Input URL Foto */}
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-400 block">Atau masukkan URL / Link Foto:</span>
                    <input
                      type="text"
                      placeholder="Paste link foto (Google Drive, Postimages, ImgBB, dsb)..."
                      value={settings.bride_photo || ''}
                      onChange={(e) => setSettingsState({ ...settings, bride_photo: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    *Jika menggunakan Google Drive, pastikan file disetel ke <em>"Siapa saja yang memiliki link"</em>. Atau gunakan tombol <strong>"Pilih Foto dari Galeri"</strong> di atas.
                  </p>

                  {/* Preview Foto */}
                  {settings.bride_photo && (
                    <div className="flex items-center gap-3 p-2.5 bg-slate-900/90 rounded-xl border border-slate-800">
                      <img
                        src={formatDirectImageUrl(settings.bride_photo)}
                        alt="Preview Wanita"
                        className="w-12 h-12 rounded-full object-cover border-2 border-rosewood-400 shrink-0"
                        onError={(e) => {
                          e.currentTarget.src = '';
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <div className="text-[11px] text-slate-300">
                        <div className="font-semibold text-emerald-400 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Foto Terpasang
                        </div>
                        <div className="text-[10px] text-slate-400">Siap ditampilkan di undangan</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* JADWAL & ALAMAT LENGKAP ACARA */}
            <div className="space-y-4 pt-4 border-t border-slate-800">
              <h3 className="text-sm font-semibold text-rose-400 flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>Waktu & Alamat Lengkap Acara</span>
              </h3>

              <div className="grid md:grid-cols-2 gap-6">
                {/* AKAD NIKAH */}
                <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                  <div className="flex items-center gap-2 text-rose-300 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-rosewood-500"></span>
                    <span>Jadwal & Lokasi Akad Nikah</span>
                  </div>
                  
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Tanggal Akad</label>
                    <input
                      type="date"
                      value={settings.akad_date || ''}
                      onChange={(e) => setSettingsState({ ...settings, akad_date: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Waktu / Jam Akad</label>
                    <input
                      type="text"
                      value={settings.akad_time || ''}
                      onChange={(e) => setSettingsState({ ...settings, akad_time: e.target.value })}
                      placeholder="Contoh: 08:00 WIB - Selesai"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Nama Tempat & Alamat Lengkap Akad</label>
                    <textarea
                      rows={3}
                      value={settings.akad_location || ''}
                      onChange={(e) => setSettingsState({ ...settings, akad_location: e.target.value })}
                      placeholder="Contoh: Masjid Agung Al-Azhar, Jl. Sisingamangaraja No.1, Selong, Kebayoran Baru, Jakarta Selatan"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400 resize-none leading-relaxed"
                    />
                  </div>
                </div>

                {/* RESEPSI NIKAH (AKTIF JIKA BIASA, TERKUNCI JIKA INTIMATE) */}
                {settings.package_type === 'intimate' ? (
                  <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col items-center justify-center text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                      <Utensils className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-serif font-bold text-sm text-slate-100">
                        Resepsi Dinonaktifkan (Paket Intimate)
                      </h4>
                      <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed">
                        Pada format <strong>Intimate Wedding</strong>, acara hanya berfokus pada <strong>Akad Nikah</strong> saja dan QR tamu berfungsi sebagai penukaran kupon makan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettingsState({ ...settings, package_type: 'biasa' })}
                      className="text-[10px] text-rose-400 hover:text-rose-300 font-semibold underline pt-1"
                    >
                      Beralih ke Paket Biasa untuk menyelenggarakan Resepsi
                    </button>
                  </div>
                ) : (
                  <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                    <div className="flex items-center gap-2 text-champagne-400 text-xs font-bold uppercase tracking-wider">
                      <span className="w-2 h-2 rounded-full bg-champagne-500"></span>
                      <span>Jadwal & Lokasi Resepsi</span>
                    </div>
                    
                    <div>
                      <label className="text-xs text-slate-300 block mb-1">Tanggal Resepsi</label>
                      <input
                        type="date"
                        value={settings.resepsi_date || ''}
                        onChange={(e) => setSettingsState({ ...settings, resepsi_date: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-slate-300 block mb-1">Waktu / Jam Resepsi</label>
                      <input
                        type="text"
                        value={settings.resepsi_time || ''}
                        onChange={(e) => setSettingsState({ ...settings, resepsi_time: e.target.value })}
                        placeholder="Contoh: 11:00 - 14:00 WIB"
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-slate-300 block mb-1">Nama Tempat & Alamat Lengkap Resepsi</label>
                      <textarea
                        rows={3}
                        value={settings.resepsi_location || ''}
                        onChange={(e) => setSettingsState({ ...settings, resepsi_location: e.target.value })}
                        placeholder="Contoh: Gedung Sasana Kriya Grand Ballroom, TMII, Jakarta Timur"
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400 resize-none leading-relaxed"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* BATAS WAKTU RSVP */}
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span>Batas Waktu Pengisian RSVP</span>
                  </div>
                  {settings.rsvp_deadline ? (
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        isRsvpDeadlinePassed(settings.rsvp_deadline)
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {isRsvpDeadlinePassed(settings.rsvp_deadline)
                        ? 'Tenggat Sudah Berakhir'
                        : `Aktif s/d ${formatRsvpDeadline(settings.rsvp_deadline)}`}
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400 bg-slate-900 px-2.5 py-0.5 rounded-full border border-slate-800">
                      Tidak dibatasi
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                  <input
                    type="datetime-local"
                    value={settings.rsvp_deadline || ''}
                    onChange={(e) => setSettingsState({ ...settings, rsvp_deadline: e.target.value })}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-amber-400"
                  />
                  {settings.rsvp_deadline && (
                    <button
                      type="button"
                      onClick={() => setSettingsState({ ...settings, rsvp_deadline: '' })}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hapus Batas Waktu</span>
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Jika diatur, tamu yang belum mengisi RSVP hingga tenggat waktu tidak dapat melakukan konfirmasi maupun mendapatkan QR Code. Catatan pengingat tenggat waktu juga akan tampil di bawah formulir RSVP undangan.
                </p>
              </div>
            </div>

            {/* LINK GOOGLE MAPS */}
            {settings.package_type === 'intimate' ? (
              /* INTIMATE: HANYA AKAD */
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-rose-300 text-sm font-bold">
                    <MapPin className="w-4 h-4 text-rosewood-500" />
                    <span>Link Google Maps Lokasi Akad Nikah</span>
                  </div>
                  {settings.google_maps_url && (
                    <a
                      href={settings.google_maps_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 font-semibold"
                    >
                      <span>Tes Link Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Tautan ini dibuka ketika tamu mengklik tombol <strong>"Buka Google Maps"</strong> pada kartu jadwal Akad Nikah di undangan pernikahan.
                </p>
                <input
                  type="text"
                  value={settings.google_maps_url || ''}
                  onChange={(e) => setSettingsState({ ...settings, google_maps_url: e.target.value })}
                  placeholder="Contoh: https://maps.app.goo.gl/... atau https://goo.gl/maps/..."
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                />
              </div>
            ) : (
              /* BIASA / REGULER: 2 LINK MAPS (AKAD & RESEPSI BISA BEDA LOKASI) */
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-4">
                <div className="flex items-center gap-2 text-rose-300 text-sm font-bold">
                  <MapPin className="w-4 h-4 text-rosewood-500" />
                  <span>Link Google Maps Lokasi Acara</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Disediakan 2 link Google Maps terpisah jika lokasi Akad Nikah dan Resepsi diselenggarakan di tempat berbeda.
                </p>

                <div className="grid md:grid-cols-2 gap-4">
                  {/* Maps Akad */}
                  <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-400 inline-block"></span>
                        Lokasi Akad Nikah
                      </span>
                      {settings.google_maps_url && (
                        <a
                          href={settings.google_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 font-semibold"
                        >
                          <span>Tes Link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <input
                      type="text"
                      value={settings.google_maps_url || ''}
                      onChange={(e) => setSettingsState({ ...settings, google_maps_url: e.target.value })}
                      placeholder="https://maps.app.goo.gl/..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                    />
                    <p className="text-[10px] text-slate-500">Membuka rute pada kartu jadwal Akad Nikah.</p>
                  </div>

                  {/* Maps Resepsi */}
                  <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400 inline-block"></span>
                        Lokasi Resepsi Nikah
                      </span>
                      {(settings.resepsi_maps_url || settings.google_maps_url) && (
                        <a
                          href={settings.resepsi_maps_url || settings.google_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 font-semibold"
                        >
                          <span>Tes Link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <input
                      type="text"
                      value={settings.resepsi_maps_url || ''}
                      onChange={(e) => setSettingsState({ ...settings, resepsi_maps_url: e.target.value })}
                      placeholder="Kosongkan jika sama dengan lokasi Akad"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                    />
                    <p className="text-[10px] text-slate-500">Membuka rute kartu Resepsi (otomatis ikut Akad jika kosong).</p>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4 pt-4 border-t border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-rose-400 flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    <span>Amplop Digital / Transfer Bank</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Atur apakah amplop digital ingin diadakan atau ditiadakan di halaman undangan.
                  </p>
                </div>

                {/* Tombol Toggle Diadakan / Ditiadakan */}
                <div className="inline-flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSettingsState({ ...settings, show_digital_envelope: true })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                      settings.show_digital_envelope !== false
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Diadakan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsState({ ...settings, show_digital_envelope: false })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                      settings.show_digital_envelope === false
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Ditiadakan</span>
                  </button>
                </div>
              </div>

              {settings.show_digital_envelope === false ? (
                <div className="bg-slate-950/70 p-4 rounded-2xl border border-dashed border-slate-800 text-center space-y-1">
                  <p className="text-xs text-rose-300 font-semibold">
                    🚫 Amplop Digital Saat Ini Ditiadakan
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                    Bagian "Amplop Digital & Hadiah" serta tombol menu Hadiah di bilah navigasi bawah otomatis disembunyikan dari halaman undangan tamu.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                      <span className="text-xs font-bold text-slate-300">Bank 1 (BCA)</span>
                      <input
                        type="text"
                        placeholder="Nama Bank (cth: Bank BCA)"
                        value={settings.bank_name || ''}
                        onChange={(e) => setSettingsState({ ...settings, bank_name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Nomor Rekening"
                        value={settings.bank_account || ''}
                        onChange={(e) => setSettingsState({ ...settings, bank_account: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono"
                      />
                      <input
                        type="text"
                        placeholder="Nama Pemilik Rekening"
                        value={settings.bank_owner || ''}
                        onChange={(e) => setSettingsState({ ...settings, bank_owner: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                      />
                    </div>

                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                      <span className="text-xs font-bold text-slate-300">Bank 2 (Mandiri / E-Wallet)</span>
                      <input
                        type="text"
                        placeholder="Nama Bank (cth: Bank Mandiri / Gopay)"
                        value={settings.bank_name_2 || ''}
                        onChange={(e) => setSettingsState({ ...settings, bank_name_2: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Nomor Rekening"
                        value={settings.bank_account_2 || ''}
                        onChange={(e) => setSettingsState({ ...settings, bank_account_2: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono"
                      />
                      <input
                        type="text"
                        placeholder="Nama Pemilik Rekening"
                        value={settings.bank_owner_2 || ''}
                        onChange={(e) => setSettingsState({ ...settings, bank_owner_2: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 italic">
                    *Catatan: Jika kedua nomor rekening dikosongkan, bagian Amplop Digital otomatis tidak akan ditampilkan di halaman undangan agar tampilan tetap bersih dan rapi.
                  </p>
                </>
              )}
            </div>

            {/* KEAMANAN & PASSWORD PANEL ADMIN */}
            <div className="space-y-4 pt-4 border-t border-slate-800">
              <h3 className="text-sm font-semibold text-rose-400 flex items-center gap-2">
                <Lock className="w-4 h-4 text-rose-400" />
                <span>Keamanan & Password Panel Admin</span>
              </h3>

              <div className="grid md:grid-cols-2 gap-4">
                {/* 1. Password Client / Panitia Acara Ini */}
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-rosewood-400" />
                      <span>Password Client Acara Ini</span>
                    </span>
                    <span className="text-[10px] text-slate-400 bg-slate-900 px-2 py-0.5 rounded-full font-mono">{selectedSlug}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Password khusus untuk akses Mode Client (<code className="text-rose-300">?client=true</code>) pada acara ini. Terpisah dari Password Admin.
                  </p>
                  <div className="relative">
                    <input
                      type={showEventPass ? 'text' : 'password'}
                      placeholder="Masukkan password client acara..."
                      value={settings.client_password || ''}
                      onChange={(e) => setSettingsState({ ...settings, client_password: e.target.value })}
                      className="w-full px-3 py-2 pr-10 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 font-sans focus:outline-none focus:border-rose-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEventPass(!showEventPass)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                      title={showEventPass ? 'Sembunyikan' : 'Tampilkan'}
                    >
                      {showEventPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    *Klik tombol <strong>"Simpan Seluruh Perubahan"</strong> di bawah untuk menerapkan.
                  </p>
                </div>

                {/* 2. Password Admin (Super Admin) */}
                {!isClientMode && (
                  <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                        <span>Password Admin (Super Admin)</span>
                      </span>
                      <span className="text-[10px] text-amber-400/90 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">Super Admin</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Password utama untuk membuka Panel Super Admin (<code className="text-amber-300">?admin=true</code>). Terpisah dari Password Client.
                    </p>
                    <div className="relative">
                      <input
                        type={showMasterPass ? 'text' : 'password'}
                        placeholder="Master password baru..."
                        value={masterPassInput}
                        onChange={(e) => setMasterPassInput(e.target.value)}
                        className="w-full px-3 py-2 pr-10 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 font-sans focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowMasterPass(!showMasterPass)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                        title={showMasterPass ? 'Sembunyikan' : 'Tampilkan'}
                      >
                        {showMasterPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!masterPassInput.trim()) {
                            alert('Password master tidak boleh kosong!');
                            return;
                          }
                          const res = await setMasterPassword(masterPassInput.trim());
                          if (isSupabaseConfigured() && !res.dbSaved) {
                            alert('⚠️ Password tersimpan di perangkat ini, namun gagal tersinkron ke database Supabase. Periksa koneksi atau konfigurasi tabel settings.');
                          }
                          setMasterPassFeedback(
                            res.dbSaved || !isSupabaseConfigured()
                              ? '✓ Master password berhasil diperbarui!'
                              : '⚠️ Tersimpan lokal (gagal sync DB)'
                          );
                          setTimeout(() => setMasterPassFeedback(null), 4000);
                        }}
                        className="py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] flex items-center gap-1.5 transition shadow-sm cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Update Master Password</span>
                      </button>
                      {masterPassFeedback && (
                        <span className="text-[11px] text-emerald-400 font-semibold animate-fade-in">{masterPassFeedback}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* BATAS WAKTU RSVP */}
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span>Batas Waktu Pengisian RSVP</span>
                  </div>
                  {settings.rsvp_deadline ? (
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        isRsvpDeadlinePassed(settings.rsvp_deadline)
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {isRsvpDeadlinePassed(settings.rsvp_deadline)
                        ? 'Tenggat Sudah Berakhir'
                        : `Aktif s/d ${formatRsvpDeadline(settings.rsvp_deadline)}`}
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400 bg-slate-900 px-2.5 py-0.5 rounded-full border border-slate-800">
                      Tidak dibatasi
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                  <input
                    type="datetime-local"
                    value={settings.rsvp_deadline || ''}
                    onChange={(e) => setSettingsState({ ...settings, rsvp_deadline: e.target.value })}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-amber-400"
                  />
                  {settings.rsvp_deadline && (
                    <button
                      type="button"
                      onClick={() => setSettingsState({ ...settings, rsvp_deadline: '' })}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hapus Batas Waktu</span>
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Jika diatur, tamu yang belum mengisi RSVP hingga tenggat waktu tidak dapat melakukan konfirmasi maupun mendapatkan QR Code. Catatan pengingat tenggat waktu juga akan tampil di bawah formulir RSVP undangan.
                </p>
              </div>
            </div>

            <div className="pt-4 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={isSaving}
                className="py-3.5 px-8 rounded-xl bg-rosewood-500 hover:bg-rosewood-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-md"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Seluruh Perubahan</span>
              </button>

              <button
                type="button"
                onClick={handleDeleteEvent}
                className="py-3.5 px-6 rounded-xl bg-rose-950/60 hover:bg-rose-900 text-rose-200 border border-rose-800 font-bold text-sm flex items-center justify-center gap-2 transition shadow-md"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Acara Ini</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: CREATE NEW EVENT */}
        {!isClientMode && activeTab === 'new_event' && (
          <form onSubmit={handleCreateNewEvent} className="bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-800 space-y-6">
            <div className="space-y-1 border-b border-slate-800 pb-3">
              <h2 className="text-xl font-serif font-bold text-rose-300 flex items-center gap-2">
                <Plus className="w-5 h-5 text-rose-400" />
                <span>Buat Acara Pernikahan Baru</span>
              </h2>
            </div>

            {/* PILIHAN TIPE ACARA (INTIMATE VS BIASA) */}
            <div className="space-y-2">
              <label className="text-xs text-slate-300 block font-semibold">Tipe Acara / Format Pernikahan</label>
              <div className="grid sm:grid-cols-2 gap-3">
                <div
                  onClick={() => setNewEventData({ ...newEventData, package_type: 'biasa' })}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                    newEventData.package_type !== 'intimate'
                      ? 'bg-rosewood-950/40 border-rose-500 ring-1 ring-rose-500'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-rose-400" />
                    <span className="font-bold text-xs text-slate-100">Biasa (Akad & Resepsi)</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Format lengkap. QR tamu berfungsi untuk scan kehadiran / buku tamu digital.
                  </p>
                </div>

                <div
                  onClick={() => setNewEventData({ ...newEventData, package_type: 'intimate' })}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition ${
                    newEventData.package_type === 'intimate'
                      ? 'bg-amber-950/40 border-amber-500 ring-1 ring-amber-500'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-amber-400" />
                    <span className="font-bold text-xs text-slate-100">Intimate (Hanya Akad)</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Format intim. QR tamu berfungsi untuk penukaran voucher makan katering.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-300 block mb-1">Nama Mempelai Pria</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Fauzi Pratama, S.Kom"
                  value={newEventData.groom_name}
                  onChange={(e) => setNewEventData({ ...newEventData, groom_name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300 block mb-1">Nama Mempelai Wanita</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Nadiah Rahmawati, S.E"
                  value={newEventData.bride_name}
                  onChange={(e) => setNewEventData({ ...newEventData, bride_name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-300 block mb-1">URL Slug Acara (Opsional)</label>
                <input
                  type="text"
                  placeholder="Contoh: fauzi-nadiah"
                  value={newEventData.event_slug}
                  onChange={(e) => setNewEventData({ ...newEventData, event_slug: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300 block mb-1">Tanggal Pernikahan</label>
                <input
                  type="date"
                  value={newEventData.akad_date}
                  onChange={(e) => setNewEventData({ ...newEventData, akad_date: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Password Client Acara Ini (Opsional)</label>
              <input
                type="text"
                placeholder="Kosongkan jika menggunakan default"
                value={newEventData.client_password || ''}
                onChange={(e) => setNewEventData({ ...newEventData, client_password: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Password ini diberikan kepada klien untuk mengelola tamu acara ini melalui link khusus klien.
              </p>
            </div>

            <button
              type="submit"
              className="py-3.5 px-8 rounded-xl bg-rosewood-500 hover:bg-rosewood-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Simpan & Buat Acara</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
