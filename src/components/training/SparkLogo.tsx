import Image from "next/image";
import "./spark-brand.css";

/** Use the complete vector lockup so symbol and lettering always keep their approved alignment. */
export function SparkLogo({ decorative = false }: { decorative?: boolean }) {
  return <Image className="training-brand" src="/brand/spark/spark-logo-chalk.svg" alt={decorative ? "" : "Spark"} width={151} height={34} priority />;
}
