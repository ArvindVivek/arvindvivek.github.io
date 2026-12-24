import Image from "next/image";

/** An organization's logo on white, or its first letter when it has none. */
export default function Logo({ src, name, size }: { src: string | null; name: string; size: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white"
    >
      {src ? (
        <Image src={src} alt="" width={size} height={size} className="size-full object-contain p-[12%]" />
      ) : (
        <span aria-hidden className="display text-c" style={{ fontSize: size * 0.55 }}>{name[0]}</span>
      )}
    </span>
  );
}
