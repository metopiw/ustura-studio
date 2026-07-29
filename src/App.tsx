import { useEffect, useState } from "react";
import { useStore } from "./store";
import { Sidebar, Topbar, EmptyState, Stream, Composer } from "./chat";
import { CommandPalette, MemoryPanel, Settings, type SettingsSection } from "./panels";

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  if (!toasts.length) return null;
  return (
    <div className="toasts">
      {toasts.map((t) => <div key={t.id} className="toast">{t.text}</div>)}
    </div>
  );
}

export default function App() {
  const { boot, convs, active, togglePalette } = useStore();
  const [settings, setSettings] = useState<SettingsSection | null>(null);
  const [bootError, setBootError] = useState("");
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    void boot()
      .catch((e: any) => setBootError(e?.message || String(e)))
      .finally(() => setBooted(true));
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); togglePalette(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const conv = convs.find((c) => c.id === active);
  const openSettings = (s: SettingsSection) => setSettings(s);

  return (
    <div className="app">
      <Sidebar onSettings={openSettings} />
      <main className="main">
        <Topbar onSettings={openSettings} />
        {bootError ? (
          <div className="empty">
            <div className="empty-kicker err">başlatma hatası</div>
            <h2>USTURA <em>açılamadı.</em></h2>
            <p>{bootError}</p>
            <p className="boot-help">
              Yerel sunucu yanıt vermiyor. Uygulamayı <b>ustura.bat</b> ile başlattığınızdan emin olun;
              sorun sürerse sunucu penceresini kapatıp yeniden açın.
            </p>
            <button className="btn primary" onClick={() => { setBootError(""); setBooted(false); void boot().catch((e: any) => setBootError(e?.message || String(e))).finally(() => setBooted(true)); }}>
              Tekrar dene
            </button>
          </div>
        ) : !booted || !conv ? (
          <div className="empty loading">
            <div className="loader" />
            <p>Veriler yükleniyor…</p>
          </div>
        ) : conv.msgs.length === 0 ? (
          <EmptyState onSettings={openSettings} />
        ) : (
          <Stream />
        )}
        {conv && !bootError && <Composer />}
      </main>
      <CommandPalette onSettings={openSettings} />
      <MemoryPanel />
      {settings && <Settings section={settings} onClose={() => setSettings(null)} />}
      <Toasts />
      <a
        className="credit-mark"
        href="https://github.com/metopiw"
        target="_blank"
        rel="noreferrer"
        title="GitHub: metopiw"
      >
        by mertpivvo
      </a>
    </div>
  );
}
