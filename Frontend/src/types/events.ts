export type Concert = {
  title: string;
  date: string;
  venue: string;
  city: string;
  artists: string;
  startingPrice: number | null;
  category: string;
  label: string;
  artwork: "sunset" | "midnight" | "summer";
};
