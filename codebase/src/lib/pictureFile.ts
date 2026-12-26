/** A picture for the player to keep: in the Pictures folder of the computer, or in the downloads when the game runs in a browser. Says where it went. */
import { shell } from '@/lib/saveFiles';

export async function savePicture(name: string, picture: Blob): Promise<string> {
  const plain = name.normalize('NFD').replace(/[^A-Za-z0-9 -]/g, '').replace(/\s+/g, ' ').trim().slice(0, 70) || 'Picture', call = shell();
  if (call) return (await call('picture_save', new Uint8Array(await picture.arrayBuffer()), { headers: { 'picture-name': plain } })) as string;
  const a = document.createElement('a'), url = URL.createObjectURL(picture); a.href = url; a.download = `${plain}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  return `${plain}.png, in your downloads`;
}
