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

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/knowledge");
    const data = await res.json();
    setItems(data.items ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  function openNew() {
    setEditing({ id: "", key: "", aliases: [], title: "", description: "", mediaType: "image", mediaUrl: "", isActive: true });
    setOpen(true);
  }

  function openEdit(item: Item) {
    setEditing({ ...item });
    setOpen(true);
  }

  async function save() {
    if (!editing) return;
    const body = {
      key: editing.key,
      aliases: editing.aliases,
      title: editing.title,
      description: editing.description,
      mediaType: editing.mediaType,
      mediaUrl: editing.mediaUrl || null,
      isActive: editing.isActive,
    };
    if (editing.id) {
      await fetch(`/api/admin/knowledge/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } else {
      await fetch("/api/admin/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    }
    setOpen(false);
    load();
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este item?")) return;
    await fetch(`/api/admin/knowledge/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openNew}><Plus className="h-4 w-4" /> Nuevo</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.id} className="overflow-hidden rounded-lg border bg-white">
            {item.mediaUrl && (
              <img src={item.mediaUrl} alt={item.title} className="h-40 w-full object-cover" />
            )}
            <div className="p-4">
              <div className="mb-1 flex items-start justify-between gap-2">
                <h3 className="font-semibold text-slate-900">{item.title}</h3>
                {!item.isActive && <span className="text-xs text-slate-400">Inactivo</span>}
              </div>
              <p className="mb-2 text-xs text-slate-500">{item.key}</p>
              <p className="line-clamp-3 text-sm text-slate-600">{item.description}</p>
              {item.aliases.length > 0 && (
                <p className="mt-2 text-xs text-slate-400">Aliases: {item.aliases.join(", ")}</p>
              )}
              <div className="mt-3 flex gap-2">
                <Button variant="outline" size="sm" onClick={() => openEdit(item)}>
                  <Pencil className="h-3 w-3" /> Editar
                </Button>
                <Button variant="ghost" size="icon" onClick={() => remove(item.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal editar/crear */}
      <Dialog open={open} onOpenChange={setOpen}>
        {editing && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing.id ? "Editar item" : "Nuevo item"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Clave (key)</Label>
                <Input value={editing.key} onChange={(e) => setEditing({ ...editing, key: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Título</Label>
                <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Descripción</Label>
                <Textarea value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} rows={4} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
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
                <div className="space-y-1.5">
                  <Label>URL del medio</Label>
                  <Input value={editing.mediaUrl ?? ""} onChange={(e) => setEditing({ ...editing, mediaUrl: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Aliases (separados por coma)</Label>
                <Input
                  value={editing.aliases.join(", ")}
                  onChange={(e) => setEditing({ ...editing, aliases: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                />
              </div>
              {editing.mediaUrl && (
                <img src={editing.mediaUrl} alt="Vista previa" className="h-32 w-full rounded-md object-cover" />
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
