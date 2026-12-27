import BrandWordmark from './BrandMark'

export default function ConfigMissing() {
  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-10" style={{ background: 'var(--bg)' }}>
      <div className="hairline-card w-full max-w-md p-6 space-y-4" role="alert">
        <BrandWordmark />
        <h1 className="text-[28px]">Supabase is not connected</h1>
        <p className="text-[15px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
          Forage Check shares accounts and fridge items with Forage. Add your public Supabase client keys to get started.
        </p>
        <ol className="list-decimal pl-5 space-y-1.5 text-sm leading-relaxed" style={{ color: 'var(--ink)' }}>
          <li>Copy <code className="font-mono text-xs bg-[var(--bg-sunk)] px-1.5 py-0.5 rounded">.env.example</code> to <code className="font-mono text-xs bg-[var(--bg-sunk)] px-1.5 py-0.5 rounded">.env.local</code>.</li>
          <li>Set <code className="font-mono text-xs bg-[var(--bg-sunk)] px-1.5 py-0.5 rounded">VITE_SUPABASE_URL</code> and <code className="font-mono text-xs bg-[var(--bg-sunk)] px-1.5 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code>.</li>
          <li>Never prefix <code className="font-mono text-xs bg-[var(--bg-sunk)] px-1.5 py-0.5 rounded">SUPABASE_SERVICE_ROLE_KEY</code> with <code className="font-mono text-xs bg-[var(--bg-sunk)] px-1.5 py-0.5 rounded">VITE_</code>.</li>
        </ol>
      </div>
    </main>
  )
}
