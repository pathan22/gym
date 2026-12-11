import heroGymFacility from "../assets/images/hero_gym_facility_1796814032076.jpg";
import facilityCardioRecovery from "../assets/images/facility_cardio_recovery_1796814030213.jpg";
import trainerCoachMale from "../assets/images/trainer_coach_male_1796814029924.jpg";
import trainerCoachFemale from "../assets/images/trainer_coach_female_1796814030220.jpg";
import galleryTrainingFloor from "../assets/images/gallery_training_floor_1796814030888.jpg";

export const GYM_ASSETS = {
  heroFacility: heroGymFacility,
  cardioRecovery: facilityCardioRecovery,
  trainerMale: trainerCoachMale,
  trainerFemale: trainerCoachFemale,
  galleryFloor: galleryTrainingFloor,
  promoVideo: "/static/videos/gym.mp4",
  paymentQr: "/static/qr.png",
} as const;
