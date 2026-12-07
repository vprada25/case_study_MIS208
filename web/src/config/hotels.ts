/** Hotels of the chain offered in the search form (demo inventory). */
export interface HotelOption {
  readonly hotelId: string;
  readonly name: string;
  readonly city: string;
}

export const HOTELS: readonly HotelOption[] = [
  { hotelId: 'HTL-BOG-01', name: 'Hotel Bogotá Centro', city: 'Bogotá' },
  { hotelId: 'HTL-MDE-01', name: 'Hotel Medellín Poblado', city: 'Medellín' },
  { hotelId: 'HTL-CTG-01', name: 'Hotel Cartagena Mar', city: 'Cartagena' },
];

export const hotelName = (hotelId: string): string =>
  HOTELS.find((hotel) => hotel.hotelId === hotelId)?.name ?? hotelId;

/** Test cards of the simulated payment provider. */
export const TEST_CARDS = [
  { token: 'tok_visa_approved', label: 'Tarjeta de prueba aprobada' },
  { token: 'tok_card_declined', label: 'Tarjeta de prueba rechazada' },
] as const;
