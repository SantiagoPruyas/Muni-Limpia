import React, { useState, useMemo, useRef, useEffect, lazy, Suspense } from 'react';
import { m } from 'motion/react';
import {
  CORRIENTES_ZONES,
  INITIAL_REPORTS,
  INITIAL_NOTIFICATIONS,
} from './data/corrientesData';
import {
  NavTab,
  ZoneLocation,
  IncidentReport,
  NotificationItem,
  UserProfile,
  FilterCategory,
  ZoneFilters,
} from './types';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { resetMapHint } from './lib/mapHint';
import { HomeScreen } from './components/HomeScreen';
import { SchedulesScreen } from './components/SchedulesScreen';
import { GuiaScreen } from './components/GuiaScreen';
import { ReportScreen } from './components/ReportScreen';
import { RouteDetailsModal } from './components/RouteDetailsModal';
import { NotificationsModal } from './components/NotificationsModal';
import { ProfileModal } from './components/ProfileModal';
import { FilterModal } from './components/FilterModal';
import { ShareModal } from './components/ShareModal';
import { MiDireccionModal } from './components/MiDireccionModal';
import { MiDireccion, resolverDireccion } from './data/zonas';
import { cargarDireccion, guardarDireccion, borrarDireccion, servicioDeDireccion } from './lib/miDireccion';
import { ToastContainer, ToastMessage } from './components/Toast';
import { DesktopPanel } from './components/DesktopPanel';
import { downloadReceipt, downloadSchedule, downloadCalendar } from './services/downloadService';
import { cityClock, nextService } from './data/schedule';
import { cargarAvisos, guardarAvisos, borrarAvisos, pedirPermisoAvisos, avisoDelSistema } from './lib/avisos';
import { APP_COLUMN, MAP_SCREEN_HEIGHT } from './lib/layout';

// Leaflet (≈43 kB gzip más su CSS) se carga recién al abrir el mapa: la app arranca en Inicio.
const MapScreen = lazy(() => import('./components/MapScreen').then((mod) => ({ default: mod.MapScreen })));

const DEFAULT_FILTERS: ZoneFilters = { category: 'todos', shift: 'todos' };
const matchesFilters = (z: ZoneLocation, f: ZoneFilters) =>
  (f.category === 'todos' || z.category === f.category) &&
  (f.shift === 'todos' || z.shift === f.shift);
const INITIAL_REMINDERS: string[] = [];
// Perfil demo ficticio (D5)
const INITIAL_PROFILE: UserProfile = {
  name: 'Vecina/o Demo',
  email: 'vecino.demo@example.com',
  neighborhood: 'Barrio Centro',
  address: 'Calle Junín 1200, Corrientes',
  notificationsEnabled: true,
  reminderMinutes: 30,
  soundEnabled: true,
};
const MAX_TOASTS = 2;
const TOAST_MS = 4500;
const CLOCK_TICK_MS = 30_000;

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('inicio');

  // Las pantallas calculan nextService con la hora actual: un re-render periódico hace avanzar "Pasa en…".
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setClockTick((t) => t + 1), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Inicio abre Reportar en el historial; al salir de la pestaña vuelve al formulario.
  const [reportView, setReportView] = useState<'nuevo' | 'historial'>('nuevo');
  // La guía abre Reportar con la categoría elegida; al salir de la pestaña se olvida.
  const [reportCategory, setReportCategory] = useState<IncidentReport['category'] | undefined>(undefined);
  useEffect(() => {
    if (activeTab !== 'reportar') {
      setReportView('nuevo');
      setReportCategory(undefined);
    }
  }, [activeTab]);

  // Inicio abre la guía con el buscador enfocado; la nav la abre normal.
  const [guiaSearchFocus, setGuiaSearchFocus] = useState(false);
  useEffect(() => {
    if (activeTab !== 'guia') setGuiaSearchFocus(false);
  }, [activeTab]);
  const openGreenPoints = () => {
    setFilters({ ...DEFAULT_FILTERS, category: 'reciclables' });
    setActiveTab('mapa');
  };

  // Cada pestaña abre arriba (si no, Inicio → historial abre a mitad de la lista).
  // Con llaves: en Chromium reciente scrollTo devuelve una Promise y React la tomaría como cleanup.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  // Horarios y las notificaciones piden abrir la hoja: cada pedido suma uno, así se reabre
  // aunque la zona sea la misma. Al salir del mapa vuelve a 0 (la nav abre el mapa sin hoja).
  const [mapSheetRequest, setMapSheetRequest] = useState(0);
  const requestMapSheet = () => setMapSheetRequest((n) => n + 1);
  useEffect(() => {
    if (activeTab !== 'mapa') setMapSheetRequest(0);
  }, [activeTab]);

  // Filtro único de zonas: lo leen las píldoras del mapa, FilterModal y Horarios.
  // Un resultado vacío queda vacío (las pantallas muestran "Limpiar filtros").
  const [filters, setFilters] = useState<ZoneFilters>(DEFAULT_FILTERS);
  const filteredZones = useMemo(() => CORRIENTES_ZONES.filter((z) => matchesFilters(z, filters)), [filters]);
  const activeFilterCount = Object.values(filters).filter((v) => v !== 'todos').length;
  const setCategory = (category: FilterCategory) => setFilters((prev) => ({ ...prev, category }));
  const clearFilters = () => setFilters(DEFAULT_FILTERS);

  const [selectedZone, setSelectedZone] = useState<ZoneLocation>(CORRIENTES_ZONES[0]);
  // Recordatorios y su anticipación quedan guardados en el teléfono.
  const [avisosGuardados] = useState(cargarAvisos);
  const [activeReminders, setActiveReminders] = useState<string[]>(avisosGuardados?.zonas ?? INITIAL_REMINDERS);

  // Seleccionar una zona que el filtro oculta (voz, notificaciones) limpia el filtro.
  // Decide con el filtro vigente, no con el del render que creó el callback (la voz tarda 1,5 s).
  const selectZone = (zone: ZoneLocation) => {
    setSelectedZone(zone);
    setFilters((prev) => (matchesFilters(zone, prev) ? prev : DEFAULT_FILTERS));
  };

  // Citizen Reports & Notifications State
  const [reports, setReports] = useState<IncidentReport[]>(INITIAL_REPORTS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const initialReportSeq = Math.max(...INITIAL_REPORTS.map((r) => Number(r.code.split('-')[2])));
  const reportSeq = useRef(initialReportSeq);

  const [profile, setProfile] = useState<UserProfile>({
    ...INITIAL_PROFILE,
    reminderMinutes: avisosGuardados?.minutos ?? INITIAL_PROFILE.reminderMinutes,
  });
  useEffect(() => {
    guardarAvisos({ zonas: activeReminders, minutos: profile.reminderMinutes });
  }, [activeReminders, profile.reminderMinutes]);

  // Dirección del vecino: se guarda en el teléfono y al abrir se vuelve a ubicar en su zona.
  const [miDireccion, setMiDireccion] = useState<MiDireccion | null>(null);
  const [showMiDireccion, setShowMiDireccion] = useState(false);
  // Cada cambio de dirección (guardar, restablecer) suma uno: así la dirección guardada que se resuelve
  // al abrir no pisa una que el vecino cargó mientras tanto.
  const direccionVersion = useRef(0);
  // Mientras se resuelve la dirección guardada, los avisos esperan: si no, saldría el de toda la zona
  // con otra hora y usaría el aviso del día que le corresponde a la cuadra.
  const [resolviendoDireccion, setResolviendoDireccion] = useState(() => cargarDireccion() !== null);
  useEffect(() => {
    const guardada = cargarDireccion();
    if (!guardada) return;
    const version = direccionVersion.current;
    resolverDireccion(guardada)
      .then((resuelta) => {
        if (direccionVersion.current === version) setMiDireccion(resuelta);
      })
      // Sin red para cargar los tramos: Inicio vuelve a pedir la dirección.
      .catch((err) => console.error('No se pudo ubicar la dirección guardada', err))
      .finally(() => setResolviendoDireccion(false));
  }, []);
  const miServicio = useMemo(() => (miDireccion ? servicioDeDireccion(miDireccion) : null), [miDireccion]);
  // La zona del vecino se muestra con la franja de su cuadra (y su pin en su casa), no con la de toda la zona.
  const zonesToShow = useMemo(
    () => (miServicio ? filteredZones.map((z) => (z.id === miServicio.id ? miServicio : z)) : filteredZones),
    [filteredZones, miServicio]
  );

  const handleSaveMiDireccion = (direccion: MiDireccion) => {
    direccionVersion.current += 1;
    setMiDireccion(direccion);
    guardarDireccion(direccion);
    setProfile((prev) => ({ ...prev, address: direccion.texto }));
    addToast({
      type: 'success',
      title: `Tu zona: ${direccion.zona.nombre}`,
      message: `El camión pasa aprox. entre las ${direccion.franja.desde} y las ${direccion.franja.hasta}.`,
    });
  };

  // Modals visibility state
  const [modalRouteZone, setModalRouteZone] = useState<ZoneLocation | null>(null);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [shareZone, setShareZone] = useState<ZoneLocation | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeq = useRef(0);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Máximo MAX_TOASTS visibles; los 'loading' esperan a updateToast para cerrarse.
  const addToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${++toastSeq.current}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, MAX_TOASTS));
    if (toast.type !== 'loading') setTimeout(() => dismissToast(id), TOAST_MS);
    return id;
  };

  const updateToast = (id: string, toast: Omit<ToastMessage, 'id'>) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...toast, id } : t)));
    setTimeout(() => dismissToast(id), TOAST_MS);
  };

  // Toggle Reminder / Avisarme
  const handleToggleReminder = (zone: ZoneLocation) => {
    const isCurrentlyActive = activeReminders.includes(zone.id);
    if (isCurrentlyActive) {
      setActiveReminders((prev) => prev.filter((id) => id !== zone.id));
      addToast({
        type: 'info',
        title: 'Recordatorio desactivado',
        message: `Ya no vas a recibir avisos de ${zone.name}.`,
      });
    } else {
      setActiveReminders((prev) => [...prev, zone.id]);
      pedirPermisoAvisos();
      addToast({
        type: 'success',
        title: 'Recordatorio activado',
        message: `Te avisamos ${profile.reminderMinutes} minutos antes de que pase (${zone.timeWindow}). Para que llegue con la app cerrada, sumalo a tu calendario.`,
      });
    }
  };

  // Recordatorios: con cada tick del reloj se revisa si alguna zona con aviso arranca dentro de la anticipación.
  // Un aviso por zona y por día; llega a la campana, como toast y, si el vecino dio permiso, como aviso del sistema.
  const avisados = useRef(new Set<string>());
  useEffect(() => {
    if (!profile.notificationsEnabled || resolviendoDireccion) return;
    for (const id of activeReminders) {
      const zone = id === miServicio?.id ? miServicio : CORRIENTES_ZONES.find((z) => z.id === id);
      if (!zone) continue;
      const service = nextService(zone);
      if (service.state === 'en-curso' || service.startsInMin > profile.reminderMinutes) continue;
      // La fecha es la del paso (no la de ahora): una franja de las 00:05 se avisa a las 23:35 del día anterior.
      const dia = cityClock(new Date(Date.now() + service.startsInMin * 60_000));
      const clave = `${id}:${dia.year}-${dia.month + 1}-${dia.date}`;
      if (avisados.current.has(clave)) continue;
      avisados.current.add(clave);
      const title = 'Sacá la bolsa';
      // Solo la cuadra del vecino tiene dirección (y puede ser "Mi ubicación"): se habla de su cuadra o de la zona.
      const message = `El camión pasa ${zone.timeWindow} por ${zone === miServicio ? 'tu cuadra' : `la ${zone.name.toLowerCase()}`}.`;
      setNotifications((prev) => [
        { id: `aviso-${clave}`, title, message, time: 'Ahora', read: false, type: 'schedule_change', zoneId: zone.id },
        ...prev,
      ]);
      addToast({ type: 'info', title, message });
      avisoDelSistema(title, message);
    }
  }, [clockTick, activeReminders, miServicio, resolviendoDireccion, profile.reminderMinutes, profile.notificationsEnabled]);

  // Descargas (D2): el toast "Generando…" se transforma en el resultado cuando sale el archivo.
  const runDownload = (loadingTitle: string, doneTitle: string, download: () => Promise<string>) => {
    const id = addToast({ type: 'loading', title: loadingTitle });
    setTimeout(() => {
      download()
        .then((fileName) => updateToast(id, { type: 'success', title: doneTitle, message: fileName }))
        .catch(() =>
          updateToast(id, { type: 'error', title: 'No se pudo descargar', message: 'Probá de nuevo en unos segundos.' })
        );
    }, 400);
  };

  const handleDownloadSchedule = (zone: ZoneLocation) =>
    runDownload('Generando horario…', 'Horario descargado', () => downloadSchedule(zone));

  const handleAddToCalendar = (zone: ZoneLocation) =>
    runDownload('Preparando el evento…', 'Abrilo para sumarlo a tu calendario', () =>
      downloadCalendar(zone, profile.reminderMinutes)
    );

  const handleDownloadReceipt = (report: IncidentReport) =>
    runDownload('Generando comprobante…', 'Comprobante descargado', () => downloadReceipt(report));

  // El código del reclamo se genera solo acá y se devuelve a quien envía.
  const handleSubmitReport = (
    newReportData: Omit<IncidentReport, 'id' | 'code' | 'createdAt' | 'status' | 'statusLabel'>
  ): IncidentReport => {
    reportSeq.current += 1;
    const code = `ML-${new Date().getFullYear()}-${String(reportSeq.current).padStart(4, '0')}`;
    const newReport: IncidentReport = {
      ...newReportData,
      id: `rep-${reportSeq.current}`,
      code,
      createdAt: new Date().toISOString(),
      status: 'enviado',
      statusLabel: 'Enviado',
      estimatedResolution: 'Evaluación técnica en curso',
    };

    setReports((prev) => [newReport, ...prev]);

    setNotifications((prev) => [
      {
        id: `notif-${code}`,
        title: `Reclamo #${code} registrado`,
        message: `${newReport.categoryLabel} en ${newReport.address}. Te avisamos cuando cambie el estado.`,
        time: 'Ahora',
        read: false,
        type: 'report_update',
      },
      ...prev,
    ]);

    // Sin toast: la pantalla de éxito de Reportar ya muestra el código.
    return newReport;
  };

  // Mark all notifications as read
  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    addToast({
      type: 'info',
      title: 'Notificaciones actualizadas',
      message: 'Todas las alertas marcadas como leídas.',
    });
  };

  // Tocar una notificación la marca como leída y, si tiene zona, la abre en el mapa.
  const handleOpenNotification = (notification: NotificationItem) => {
    setNotifications((prev) => prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)));
    // El aviso de la cuadra del vecino abre su franja, no la de toda la zona.
    const zone =
      notification.zoneId === miServicio?.id ? miServicio : CORRIENTES_ZONES.find((z) => z.id === notification.zoneId);
    if (zone) {
      selectZone(zone);
      requestMapSheet();
      setActiveTab('mapa');
    }
  };

  // "Restablecer demo": vuelve todo a un primer arranque.
  const handleResetDemo = () => {
    setReports(INITIAL_REPORTS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setActiveReminders(INITIAL_REMINDERS);
    borrarAvisos();
    avisados.current.clear();
    setFilters(DEFAULT_FILTERS);
    setSelectedZone(CORRIENTES_ZONES[0]);
    setProfile(INITIAL_PROFILE);
    direccionVersion.current += 1;
    setMiDireccion(null);
    borrarDireccion();
    reportSeq.current = initialReportSeq;
    resetMapHint();
    setActiveTab('inicio');
    setToasts([]);
    addToast({ type: 'info', title: 'Demo restablecida', message: 'Volvimos todo al estado inicial.' });
  };

  return (
    <div className="min-h-screen bg-surface text-ink-body flex flex-col selection:bg-brand-600 selection:text-white">
      {/* Top Header */}
      <Header
        notifications={notifications}
        onGoHome={() => setActiveTab('inicio')}
        onOpenNotifications={() => setShowNotificationsModal(true)}
        onOpenProfile={() => setShowProfileModal(true)}
      />

      {/* Columna de la app (D1). pt-16 compensa el header fijo. */}
      <main className={`flex-1 ${APP_COLUMN} lg:border-x lg:border-line pt-16 flex flex-col`}>
        {/* Cambio de pestaña: fade corto, solo opacidad (un transform rompería los `fixed` de adentro). */}
        <m.div
          key={activeTab}
          className="flex-1 flex flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
        >
          {activeTab === 'mapa' && (
            <Suspense fallback={<div className={`${MAP_SCREEN_HEIGHT} bg-surface-muted`} />}>
            <MapScreen
              zones={zonesToShow}
              selectedZone={selectedZone}
              onSelectZone={selectZone}
              activeCategory={filters.category}
              onSelectCategory={setCategory}
              onClearFilters={clearFilters}
              activeFilterCount={activeFilterCount}
              onOpenRouteDetails={(zone) => setModalRouteZone(zone)}
              onOpenFilter={() => setShowFilterModal(true)}
              onShare={(zone) => setShareZone(zone)}
              onToggleReminder={handleToggleReminder}
              activeReminders={activeReminders}
              sheetRequest={mapSheetRequest}
            />
            </Suspense>
          )}
  
          {activeTab === 'inicio' && (
            <HomeScreen
              currentZone={miServicio}
              miDireccion={miDireccion}
              onOpenMiDireccion={() => setShowMiDireccion(true)}
              reports={reports}
              profile={profile}
              onNavigate={(tab) => setActiveTab(tab)}
              onOpenGreenPoints={openGreenPoints}
              onOpenGuia={(buscar) => {
                setGuiaSearchFocus(buscar);
                setActiveTab('guia');
              }}
              onOpenReportHistory={() => {
                setReportView('historial');
                setActiveTab('reportar');
              }}
              onToggleReminder={handleToggleReminder}
              onExportSchedule={handleDownloadSchedule}
              onAddToCalendar={handleAddToCalendar}
              isReminderActive={!!miServicio && activeReminders.includes(miServicio.id)}
            />
          )}
  
          {activeTab === 'horarios' && (
            <SchedulesScreen
              zones={zonesToShow}
              activeCategory={filters.category}
              onSelectCategory={setCategory}
              onClearFilters={clearFilters}
              activeFilterCount={activeFilterCount}
              onSelectZone={(zone) => {
                selectZone(zone);
                requestMapSheet();
                setActiveTab('mapa');
              }}
              onOpenRouteDetails={(zone) => setModalRouteZone(zone)}
              onToggleReminder={handleToggleReminder}
              onExportSchedule={handleDownloadSchedule}
              onShare={(zone) => setShareZone(zone)}
              activeReminders={activeReminders}
              miDireccion={miDireccion}
              miServicio={miServicio}
              onOpenMiDireccion={() => setShowMiDireccion(true)}
              onAddToCalendar={handleAddToCalendar}
            />
          )}
  
          {activeTab === 'guia' && (
            <GuiaScreen
              miServicio={miServicio}
              onOpenMiDireccion={() => setShowMiDireccion(true)}
              onOpenGreenPoints={openGreenPoints}
              onReport={(category) => {
                setReportCategory(category);
                setActiveTab('reportar');
              }}
              autoFocusSearch={guiaSearchFocus}
            />
          )}

          {activeTab === 'reportar' && (
            <ReportScreen
              reports={reports}
              onSubmitReport={handleSubmitReport}
              onExportReport={handleDownloadReceipt}
              profile={profile}
              initialView={reportView}
              initialCategory={reportCategory}
              miServicio={miServicio}
              onOpenMiDireccion={() => setShowMiDireccion(true)}
            />
          )}
        </m.div>
      </main>

      {/* Bottom Floating Navigation */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        reportCount={reports.filter((r) => r.status !== 'resuelto').length}
      />

      {/* Modals & Dialog Overlays */}
      <RouteDetailsModal
        zone={modalRouteZone}
        onClose={() => setModalRouteZone(null)}
        onExportSchedule={handleDownloadSchedule}
      />

      {showNotificationsModal && (
        <NotificationsModal
          notifications={notifications}
          onClose={() => setShowNotificationsModal(false)}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onClearAll={() => setNotifications([])}
          onOpenNotification={handleOpenNotification}
        />
      )}

      {showProfileModal && (
        <ProfileModal
          profile={profile}
          onResetDemo={handleResetDemo}
          onClose={() => setShowProfileModal(false)}
          onSaveProfile={(newProf) => {
            setProfile(newProf);
            addToast({
              type: 'success',
              title: 'Perfil actualizado',
              message: 'Guardamos tus datos.',
            });
          }}
        />
      )}

      {showFilterModal && (
        <FilterModal
          filters={filters}
          onClose={() => setShowFilterModal(false)}
          onApplyFilters={setFilters}
          countResults={(f) => CORRIENTES_ZONES.filter((z) => matchesFilters(z, f)).length}
        />
      )}

      {showMiDireccion && (
        <MiDireccionModal
          actual={miDireccion}
          onSave={handleSaveMiDireccion}
          onClose={() => setShowMiDireccion(false)}
        />
      )}

      {shareZone && (
        <ShareModal
          zone={shareZone}
          onClose={() => setShareZone(null)}
        />
      )}

      <DesktopPanel />

      {/* Toast Notification Container */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
