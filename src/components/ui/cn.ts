/** Basit className birleştirici (falsy değerleri atar). */
export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}
