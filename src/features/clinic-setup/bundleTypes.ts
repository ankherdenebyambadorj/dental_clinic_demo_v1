export type Bundle = {
  id: string;
  name: string;
  price: number;
  active: boolean;
  services: { id: string; name: string; price: number }[];
  servicesTotal: number;
};
