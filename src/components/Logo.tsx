import Link from "next/link";

export function Logo() {
  return (
    <Link className="logo" href="/" aria-label="Södertälje SK Training Club startsida">
      <span className="logo__mark" aria-hidden="true">
        SSK
      </span>
      <span className="logo__text">
        Södertälje SK
        <span>Training Club</span>
      </span>
    </Link>
  );
}
