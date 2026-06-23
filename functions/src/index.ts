import {setGlobalOptions} from "firebase-functions";
setGlobalOptions({maxInstances: 10});



// Payment Methods
export {createPaymentMethod} from "./paymentMethods/createPaymentMethod";
export {deletePaymentMethod} from "./paymentMethods/deletePaymentMethod";
export {getPaymentMethod} from "./paymentMethods/getPaymentMethod";
export {getPaymentMethods} from "./paymentMethods/getPaymentMethods";
export {updatePaymentMethod} from "./paymentMethods/updatePaymentMethod";

// Payments
export {createPaymentIntent} from "./payments/createPaymentIntent";

// Reservations
export {createReservation} from "./reservations/createReservation";
export {completeReservation} from "./reservations/completeReservation";
export {createDirectReservation} from "./reservations/createDirectReservation";
export {deleteReservation} from "./reservations/deleteReservation";
export {getNextActiveReservation} from "./reservations/getNextActiveReservation";
export {getReservations} from "./reservations/getReservations";
export {getSpaceReservations} from "./reservations/getSpaceReservations";
export {getUserReservations} from "./reservations/getUserReservations";
export {updateReservation} from "./reservations/updateReservation";


// Seats
export {confirmSeatHold} from "./seats/confirmSeatHold";
export {createSeat} from "./seats/createSeat";
export {deleteSeat} from "./seats/deleteSeat";
export {getSeats} from "./seats/getSeats";
export {holdSeat} from "./seats/holdSeat";
export {updateSeat} from "./seats/updateSeat";

// Services
export {createService} from "./services/createService";
export {deleteService} from "./services/deleteService";
export {getService} from "./services/getService";
export {updateService} from "./services/updateService";

// Spaces
export {createSpace} from "./spaces/createSpace";
export {deleteSpace} from "./spaces/deleteSpace";
export {getSpaces} from "./spaces/getSpaces";
export {searchSpaces} from "./spaces/searchSpaces";
export {updateSpace} from "./spaces/updateSpace";

