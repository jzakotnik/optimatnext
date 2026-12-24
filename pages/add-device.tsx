import { useState } from "react";
import type { FormEvent } from "react";

export default function AddDevice() {
  const [mac, setMac] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/known-client", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mac, name }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setMsg({
        ok: true,
        text: json.added
          ? `Added ${json.mac}. It disappears from the unknown list on the next poll.`
          : `${json.mac} was already known.`,
      });
      if (json.added) {
        setMac("");
        setName("");
      }
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const input =
    "w-full rounded border border-white/20 bg-transparent px-3 py-2 outline-none focus:border-white/50";

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="mb-4 text-xl font-semibold">Add known device</h1>
      <form onSubmit={submit} className="space-y-3">
        <input
          className={input}
          placeholder="MAC, e.g. aa:bb:cc:dd:ee:ff"
          value={mac}
          onChange={(e) => setMac(e.target.value)}
          required
          autoFocus
        />
        <input
          className={input}
          placeholder="Name (optional)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-white/15 px-4 py-2 hover:bg-white/25 disabled:opacity-50"
        >
          {busy ? "Adding…" : "Add device"}
        </button>
      </form>
      {msg && (
        <p className={`mt-4 ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>
      )}
      <p className="mt-6 text-sm opacity-60">
        Or via API: <code>curl -X POST -H &apos;Content-Type: application/json&apos; -d
        &apos;{`{"mac":"aa:bb:cc:dd:ee:ff"}`}&apos; /api/known-client</code>
      </p>
    </main>
  );
}
