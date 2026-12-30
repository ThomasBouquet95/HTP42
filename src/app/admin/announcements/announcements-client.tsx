"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/badge";
import { Button, FormField, FormTextarea } from "@/components/form-controls";
import { ConfirmDialog, Modal } from "@/components/modal";
import { PageHeader } from "@/components/page-header";
import {
  MAX_ANNOUNCEMENT_BODY,
  MAX_ANNOUNCEMENT_TITLE,
  MAX_ANNOUNCEMENTS_ON_HOME,
  announcementState,
  liveAnnouncements,
  type Announcement,
} from "@/lib/announcement-rules";
import { formatHumanDate } from "@/lib/dates";

type Draft = { id: string | null; title: string; body: string; expiresOn: string; published: boolean };
const EMPTY: Draft = { id: null, title: "", body: "", expiresOn: "", published: true };

export function AnnouncementsClient({
  initial,
  today,
  canEdit,
}: {
  initial: Announcement[];
  today: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<Announcement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const onHome = new Set(liveAnnouncements(items, today).map((a) => a.id));
  const liveCount = items.filter((a) => announcementState(a, today) === "live").length;

  async function call(method: "POST" | "PUT" | "DELETE", body: unknown) {
    const res = await fetch("/api/admin/announcements", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong.");
    return data as { announcement?: Announcement };
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const upsert = (a: Announcement) =>
    setItems((prev) =>
      (prev.some((x) => x.id === a.id) ? prev.map((x) => (x.id === a.id ? a : x)) : [a, ...prev]).sort((x, y) =>
        y.createdAt.localeCompare(x.createdAt),
      ),
    );

  const saveDraft = () =>
    run(async () => {
      if (!draft) return;
      const payload = { title: draft.title, body: draft.body, expiresOn: draft.expiresOn, published: draft.published };
      const data = draft.id ? await call("PUT", { id: draft.id, ...payload }) : await call("POST", payload);
      if (data.announcement) upsert(data.announcement);
      setDraft(null);
    });

  const togglePublished = (a: Announcement) =>
    run(async () => {
      const data = await call("PUT", { id: a.id, title: a.title, body: a.body, expiresOn: a.expiresOn, published: !a.published });
      if (data.announcement) upsert(data.announcement);
    });

  const remove = () =>
    run(async () => {
      if (!toDelete) return;
      await call("DELETE", { id: toDelete.id });
      setItems((prev) => prev.filter((x) => x.id !== toDelete.id));
      setToDelete(null);
    });

  return (
    <>
      <PageHeader
        title="Announcements"
        subtitle={`· ${liveCount} on show · ${items.length} total`}
        actions={
          canEdit ? (
            <Button tone="primary" size="sm" onClick={() => { setError(""); setDraft(EMPTY); }}>
              New announcement
            </Button>
          ) : null
        }
      />
      <p className="-mt-2 mb-4 max-w-2xl text-xs text-slate-500">
        Shown to everyone on their home page, newest first. The home page shows the {MAX_ANNOUNCEMENTS_ON_HOME} most recent.
      </p>

      {error && !draft ? <p className="mb-3 text-xs text-rose-600">{error}</p> : null}

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-900">No announcements yet</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            Tell the network what you are looking for, for example an expert for an upcoming mission.
          </p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {items.map((a) => {
            const state = announcementState(a, today);
            return (
              <li key={a.id} className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 first:border-t-0 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="min-w-0 break-words text-sm font-medium text-slate-900">{a.title}</h2>
                    {state === "live" ? (
                      <Badge tone="success">{onHome.has(a.id) ? "On show" : "On show (older, not on home)"}</Badge>
                    ) : state === "expired" ? (
                      <Badge tone="warning">Ended</Badge>
                    ) : (
                      <Badge tone="neutral">Hidden</Badge>
                    )}
                  </div>
                  {a.body ? (
                    <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-slate-600">{a.body}</p>
                  ) : null}
                  <p className="mt-2 text-[11px] text-slate-400">
                    {formatHumanDate(a.createdAt.slice(0, 10) || null)}
                    {a.createdBy ? ` · ${a.createdBy}` : ""}
                    {a.expiresOn ? ` · shown until ${formatHumanDate(a.expiresOn)}` : ""}
                  </p>
                </div>
                {canEdit ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setError("");
                        setDraft({ id: a.id, title: a.title, body: a.body, expiresOn: a.expiresOn, published: a.published });
                      }}
                    >
                      Edit
                    </Button>
                    <Button size="sm" disabled={busy} onClick={() => void togglePublished(a)}>
                      {a.published ? "Hide" : "Publish"}
                    </Button>
                    <Button size="sm" tone="danger" disabled={busy} onClick={() => setToDelete(a)}>
                      Delete
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Edit announcement" : "New announcement"}
        busy={busy}
        footer={
          <>
            <Button onClick={() => setDraft(null)} disabled={busy}>
              Cancel
            </Button>
            <Button tone="primary" onClick={() => void saveDraft()} disabled={busy || !draft?.title.trim()}>
              {busy ? "Saving…" : draft?.published ? "Publish" : "Save as hidden"}
            </Button>
          </>
        }
      >
        {draft ? (
          <div className="space-y-4">
            <FormField
              label="Title"
              required
              value={draft.title}
              maxLength={MAX_ANNOUNCEMENT_TITLE}
              placeholder="Looking for a clinical data architect from March"
              onChange={(v) => setDraft({ ...draft, title: v })}
            />
            <FormTextarea
              label="Message"
              rows={5}
              value={draft.body}
              placeholder="Context, dates, and who to contact."
              hint={
                <span className={draft.body.length > MAX_ANNOUNCEMENT_BODY ? "text-rose-600" : "text-slate-400"}>
                  {draft.body.length} / {MAX_ANNOUNCEMENT_BODY}
                </span>
              }
              onChange={(v) => setDraft({ ...draft, body: v })}
            />
            <FormField
              label="Show until"
              type="date"
              value={draft.expiresOn}
              hint={<span className="text-slate-400">Optional. Leave empty to keep it on show until you hide it.</span>}
              onChange={(v) => setDraft({ ...draft, expiresOn: v })}
            />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={draft.published}
                onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
              />
              Show on everyone&apos;s home page
            </label>
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this announcement?"
        message={<>&ldquo;{toDelete?.title}&rdquo; will be removed for everyone. To take it down but keep it, hide it instead.</>}
        confirmLabel="Delete"
        confirmTone="danger"
        busy={busy}
        onCancel={() => setToDelete(null)}
        onConfirm={() => void remove()}
      />
    </>
  );
}
