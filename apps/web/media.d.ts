import type { StaticImageData } from "next/image";

declare module "*.webp" {
  const data: StaticImageData;
  export default data;
}

declare module "*.png" {
  const data: StaticImageData;
  export default data;
}

declare module "*.jpg" {
  const data: StaticImageData;
  export default data;
}

declare module "*.jpeg" {
  const data: StaticImageData;
  export default data;
}

declare module "*.gif" {
  const data: StaticImageData;
  export default data;
}

declare module "*.svg" {
  const data: StaticImageData;
  export default data;
}
