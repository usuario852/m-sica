import type { WaMsg, WaAlbumLink } from './whatsapp';

/** A bounded, evidence-preserving batch. No message text is truncated. */
export interface CycleWindow { anchorId: number | null; messages: WaMsg[]; oversize: boolean }

export function cycleWindows(messages: WaMsg[], links: WaAlbumLink[], maxChars = 18000): CycleWindow[] {
  if (!messages.length) return [];
  if (!Number.isInteger(maxChars) || maxChars < 100) throw new Error('Invalid window size');
  const anchors = [...new Set(links.map(l => l.id))].sort((a,b)=>a-b);
  const groups: { anchorId: number | null; messages: WaMsg[] }[] = [];
  if (!anchors.length) groups.push({ anchorId: null, messages });
  else {
    const first = messages.findIndex(m => m.id === anchors[0]);
    if (first > 0) groups.push({ anchorId: null, messages: messages.slice(0,first) });
    for (let i=0; i<anchors.length; i++) {
      const start = messages.findIndex(m => m.id === anchors[i]);
      const end = i+1<anchors.length ? messages.findIndex(m => m.id === anchors[i+1]) : messages.length;
      if (start>=0) groups.push({ anchorId: anchors[i], messages: messages.slice(start,end<0?messages.length:end) });
    }
  }
  const out: CycleWindow[] = [];
  for (const group of groups) {
    let batch: WaMsg[] = []; let size = 0;
    const flush = () => { if (batch.length) out.push({anchorId:group.anchorId,messages:batch,oversize:false}); batch=[];size=0; };
    for (const m of group.messages) {
      const chars = m.text.length + m.who.length + 48;
      if (chars > maxChars) { flush(); out.push({anchorId:group.anchorId,messages:[m],oversize:true}); continue; }
      if (batch.length && size+chars > maxChars) flush();
      batch.push(m); size+=chars;
    }
    flush();
  }
  return out;
}

export function windowLines(w: CycleWindow): string {
  return w.messages.map(m=>`[${m.id}] ${m.date} ${m.who}: ${m.text}`).join('\n\n');
}
