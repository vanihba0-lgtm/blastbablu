import { useState } from 'react';
import {
  GAME_VERSION,
  isDownloadReady,
  PLATFORM_RELEASES,
  RELEASE_DATE,
  type ReleasePlatformKey,
} from '../game/distribution/ReleaseMetadata';
import './DistributionPortalScreen.css';

export interface DistributionPortalScreenProps {
  onLaunchPlay: () => void;
  onOpenCharacterLab: () => void;
}

type PortalTab = 'home' | 'download' | 'about';

const PLATFORM_ORDER: ReleasePlatformKey[] = ['android', 'windows', 'browser'];

export function DistributionPortalScreen({
  onLaunchPlay,
  onOpenCharacterLab,
}: DistributionPortalScreenProps) {
  const [tab, setTab] = useState<PortalTab>('home');

  return (
    <div className="portal-shell">
      <header className="portal-nav">
        <div className="portal-brand">
          <span className="portal-dot" />
          <span className="portal-wordmark">BLAST BABLU!</span>
          <span className="portal-ver">v{GAME_VERSION}</span>
        </div>

        <nav className="portal-links">
          <button
            type="button"
            className={tab === 'home' ? 'active' : ''}
            onClick={() => setTab('home')}
          >
            HOME
          </button>
          <button
            type="button"
            className={tab === 'download' ? 'active' : ''}
            onClick={() => setTab('download')}
          >
            DOWNLOAD
          </button>
          <button type="button" onClick={onLaunchPlay}>
            PLAY NOW
          </button>
          <button
            type="button"
            className={tab === 'about' ? 'active' : ''}
            onClick={() => setTab('about')}
          >
            ABOUT
          </button>
        </nav>
      </header>

      <main className="portal-main">
        {tab === 'home' && (
          <>
            <section className="portal-hero">
              <span className="portal-kicker">BATTLEWORLD · 2–12 PLAYER SURVIVAL</span>
              <h1>ONE GAME. THREE WAYS TO PLAY.</h1>
              <p className="portal-lead">
                Drop into Battleworld with your friends. Fight off the Kittu invasion using
                a single shared game core built for Android APK, Windows Desktop, and instant
                Browser Play.
              </p>
              <div className="portal-hero-actions">
                <button type="button" className="portal-cta primary" onClick={onLaunchPlay}>
                  PLAY IN BROWSER (/play)
                </button>
                <button
                  type="button"
                  className="portal-cta"
                  onClick={() => setTab('download')}
                >
                  VIEW DOWNLOADS
                </button>
              </div>
            </section>

            <section className="portal-grid">
              {PLATFORM_ORDER.map((key) => {
                const info = PLATFORM_RELEASES[key];
                const ready = isDownloadReady(info);
                return (
                  <article key={key} className={`portal-card ${ready ? 'ready' : ''}`}>
                    <div className="portal-card-top">
                      <span className="portal-platform">{info.platform.toUpperCase()}</span>
                      <span className={`portal-status ${ready ? 'ok' : 'soon'}`}>
                        {ready ? 'AVAILABLE' : 'COMING SOON'}
                      </span>
                    </div>
                    <h2>{info.label}</h2>
                    <p className="portal-req">{info.requirements}</p>
                    <p className="portal-notes">{info.notes}</p>
                    {ready ? (
                      <button
                        type="button"
                        className="portal-card-btn primary"
                        onClick={onLaunchPlay}
                      >
                        PLAY NOW
                      </button>
                    ) : (
                      <button type="button" className="portal-card-btn" disabled>
                        BUILD PENDING — COMING SOON
                      </button>
                    )}
                  </article>
                );
              })}
            </section>
          </>
        )}

        {tab === 'download' && (
          <section className="portal-downloads">
            <h2>Release &amp; Installation — v{GAME_VERSION} ({RELEASE_DATE})</h2>
            <p className="portal-lead small">
              Native installers are never faked. Download links appear automatically once
              verified artifacts are compiled and hosted (e.g., via GitHub Releases).
            </p>
            <div className="portal-grid">
              {PLATFORM_ORDER.map((key) => {
                const info = PLATFORM_RELEASES[key];
                const ready = isDownloadReady(info);
                return (
                  <article key={key} className="portal-card">
                    <div className="portal-card-top">
                      <span className="portal-platform">{info.label}</span>
                      <span className={`portal-status ${ready ? 'ok' : 'soon'}`}>
                        {ready ? 'AVAILABLE' : 'COMING SOON'}
                      </span>
                    </div>
                    <div className="portal-meta">
                      <div><strong>Version:</strong> {info.version}</div>
                      <div><strong>Artifact:</strong> {info.fileName ?? 'Web App (/play)'}</div>
                      <div><strong>Size:</strong> {info.fileSizeLabel ?? 'Pending build'}</div>
                    </div>
                    <ol className="portal-steps">
                      {info.installSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    {ready ? (
                      <button
                        type="button"
                        className="portal-card-btn primary"
                        onClick={onLaunchPlay}
                      >
                        LAUNCH /play
                      </button>
                    ) : (
                      <button type="button" className="portal-card-btn" disabled>
                        COMING SOON
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'about' && (
          <section className="portal-about">
            <h2>About BLAST BABLU!</h2>
            <p>
              <strong>BLAST BABLU!</strong> is an original 2-to-12-player multiplayer 3D
              survival game set on <strong>Battleworld</strong>, where an alien species called{' '}
              <strong>Kittu</strong> invades speaking only the word <em>&ldquo;Bablu&rdquo;</em>.
            </p>
            <p>
              All three delivery targets (Android APK via Capacitor, Windows installer via
              Tauri 2, and Browser PWA via Vite + Vercel) share one React + TypeScript +
              Three.js gameplay core, one action-based input system (<strong>BATTLEGLYPH</strong>{' '}
              on mobile, keyboard/mouse on laptop), and one host-authoritative network protocol.
            </p>
            <div className="portal-hero-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="button" className="portal-cta primary" onClick={onLaunchPlay}>
                LAUNCH /play
              </button>
              <button type="button" className="portal-cta" onClick={onOpenCharacterLab}>
                Dev Character Lab
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
