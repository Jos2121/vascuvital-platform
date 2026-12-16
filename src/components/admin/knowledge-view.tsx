// src/components/admin/knowledge-view.tsx — CRUD de KnowledgeItem.
"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Trash2, Plus, Pencil } from "lucide-react";

interface Item {
  id: string;
  key: string;
  aliases: string[];
  title: string;
  description: string;
  mediaType: "image" | "video" | "audio" | null;
  mediaUrl: string | null;
  isActive: boolean;
}

export function KnowledgeView() {
  const [items, setItems] = useState<Item[]>([]);
  const [editing, setEditing] = useState<Item | null>(null);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const PAGE_SIZE = 8;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/knowledge?page=${page}`);
    const data = await res.json();
    setItems(data.items ?? []);
    setTotal(data.total ?? 0);
  }, [page]);

  useEffect(() => { load(); }, [load]);

  function openNew() {
    setEditing({ id: "", key: "", aliases: [], title: "", description: "", mediaType: "image", mediaUrl: "", isActive: true });
    setError(null);
    setOpen(true);
  }

  function openEdit(item: Item) {
    setEditing({ ...item });
    setError(null);
    setOpen(true);
  }

  async function save() {
    if (!editing) return;
    if (!editing.key.trim() || !editing.title.trim() || !editing.description.trim()) {
      setError("La clave, el título y la descripción son obligatorios.");
      return;
    }
    setError(null);
    const body = {
      key: editing.key.trim(),
      aliases: editing.aliases,
      title: editing.title.trim(),
      description: editing.description.trim(),
      mediaType: editing.mediaType,
      mediaUrl: editing.mediaUrl || null,
      isActive: editing.isActive,
    };
    const res = editing.id
      ? await fetch(`/api/admin/knowledge/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      : await fetch("/api/admin/knowledge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.message ?? "No se pudo guardar el item.");
      return;
    }
    setOpen(false);
    setPage(1);
    load();
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este item?")) return;
    await fetch(`/api/admin/knowledge/${id}`, { method: "DELETE" });
    setPage(1);
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={openNew} className="gap-2"><Plus className="h-4 w-4" /> Nuevo</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => (
          <div key={item.id} className="group overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_10px_30px_-18px_rgba(15,23,42,0.18)] transition-all hover:shadow-md">
            {item.mediaUrl ? (
              <div className="relative h-40 w-full overflow-hidden bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.mediaUrl} alt={item.title} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
              </div>
            ) : (
              <div className="flex h-40 w-full items-center justify-center bg-slate-50 text-slate-300">
                <span className="text-sm">Sin imagen</span>
              </div>
            )}
            <div className="p-4">
              <div className="mb-1 flex items-start justify-between gap-2">
                <h3 className="font-semibold text-slate-900">{item.title}</h3>
                {!item.isActive && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-400">Inactivo</span>}
              </div>
              <p className="mb-2 text-[11px] font-mono text-slate-400">{item.key}</p>
              <p className="line-clamp-2 text-sm text-slate-600">{item.description}</p>
              {item.aliases.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {item.aliases.slice(0, 3).map((a) => (
                    <span key={a} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">{a}</span>
                  ))}
                  {item.aliases.length > 3 && <span className="text-[11px] text-slate-400">+{item.aliases.length - 3}</span>}
                </div>
              )}
              <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                <Button variant="outline" size="sm" onClick={() => openEdit(item)} className="gap-1.5">
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
                <Button variant="ghost" size="icon" onClick={() => remove(item.id)} className="h-9 w-9 text-slate-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Paginación */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {`${total} item${total === 1 ? "" : "s"} · página ${page} de ${totalPages}`}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
            Anterior
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
            Siguiente
          </Button>
        </div>
      </div>

      {/* Modal editar/crear */}
      <Dialog open={open} onOpenChange={setOpen}>
        {editing && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing.id ? "Editar item" : "Nuevo item"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Clave (key)</Label>
                <Input value={editing.key} onChange={(e) => setEditing({ ...editing, key: e.target.value })} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Título</Label>
                <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Descripción</Label>
                <Textarea value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} rows={4} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Tipo de medio</Label>
                  <Select
                    value={editing.mediaType ?? ""}
                    onChange={(e) => setEditing({ ...editing, mediaType: (e.target.value || null) as Item["mediaType"] })}
                  >
                    <option value="">Sin medio</option>
                    <option value="image">Imagen</option>
                    <option value="video">Video</option>
                    <option value="audio">Audio</option>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>URL del medio</Label>
                  <Input value={editing.mediaUrl ?? ""} onChange={(e) => setEditing({ ...editing, mediaUrl: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Aliases (separados por coma)</Label>
                <Input
                  value={editing.aliases.join(", ")}
                  onChange={(e) => setEditing({ ...editing, aliases: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                />
              </div>
              {editing.mediaUrl && (
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={editing.mediaUrl} alt="Vista previa" className="h-32 w-full object-cover" />
                </div>
              )}
              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">{error}</p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button onClick={save}>Guardar</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
