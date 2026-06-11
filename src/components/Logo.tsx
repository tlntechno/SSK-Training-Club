import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link className="logo" href="/" aria-label="Södertälje SK Training Club startsida">
      <Image
        className="logo__image"
        src="/brand/ssk-training-club-logo.svg"
        alt=""
        width={64}
        height={64}
        priority
      />
      <span className="logo__text">
        Södertälje SK
        <span>Training Club</span>
      </span>
    </Link>
  );
}
