/** Opens the share menu of the phone, or saves the file where there is none. */
export async function shareFile(name: string, data: unknown): Promise<'shared' | 'saved' | 'cancelled'> {
  // JSON inside, but Chrome on Android shares only a few file types, and text is one of them.
  const file = new File([JSON.stringify(data)], name, { type: 'text/plain' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return 'shared';
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return 'saved';
}
