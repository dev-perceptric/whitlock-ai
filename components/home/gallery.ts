import type { StaticImageData } from "next/image";
import administrator from "./photos/administrator.webp";
import answering from "./photos/answering.webp";
import associate from "./photos/associate.webp";
import calling from "./photos/calling.webp";
import citing from "./photos/citing.webp";
import client from "./photos/client.webp";
import clinic from "./photos/clinic.webp";
import clipboard from "./photos/clipboard.webp";
import desk from "./photos/desk.webp";
import developers from "./photos/developers.webp";
import doctor from "./photos/doctor.webp";
import drafting from "./photos/drafting.webp";
import focus from "./photos/focus.webp";
import formal from "./photos/formal.webp";
import handshake from "./photos/handshake.webp";
import home from "./photos/home.webp";
import judge from "./photos/judge.webp";
import laptops from "./photos/laptops.webp";
import leaning from "./photos/leaning.webp";
import listening from "./photos/listening.webp";
import lookout from "./photos/lookout.webp";
import meeting from "./photos/meeting.webp";
import office from "./photos/office.webp";
import pair from "./photos/pair.webp";
import paralegal from "./photos/paralegal.webp";
import partner from "./photos/partner.webp";
import phone from "./photos/phone.webp";
import plant from "./photos/plant.webp";
import plants from "./photos/plants.webp";
import portrait from "./photos/portrait.webp";
import red from "./photos/red.webp";
import smiling from "./photos/smiling.webp";
import steps from "./photos/steps.webp";
import stone from "./photos/stone.webp";
import store from "./photos/store.webp";
import street from "./photos/street.webp";
import thinking from "./photos/thinking.webp";
import three from "./photos/three.webp";
import towers from "./photos/towers.webp";
import turbines from "./photos/turbines.webp";
import typing from "./photos/typing.webp";
import walking from "./photos/walking.webp";
import welcome from "./photos/welcome.webp";

/** `down` is which part to keep when a wide space crops the photo, from 0 (top) to 100 (bottom). */
const photo = (src: StaticImageData, alt: string, down = 25) => ({ src, alt, down });

/** Every photo the public pages can use, with its description. Credits are in CREDITS.md, next to the photos. */
export const GALLERY = {
  administrator: photo(administrator, "A smiling woman in a navy sweater leaning on a brick wall"),
  answering: photo(answering, "A woman in a red top reading email on her laptop"),
  associate: photo(associate, "A woman in a teal blazer smiling at someone off camera"),
  calling: photo(calling, "A man in a navy suit talking on his phone outside"),
  citing: photo(citing, "A smiling lawyer in a navy suit outside an office building"),
  client: photo(client, "A lawyer smiling across the table at two clients"),
  clinic: photo(clinic, "A nurse pushing a wheelchair through a hospital waiting room"),
  clipboard: photo(clipboard, "A woman in a black blazer listening to a man while she takes notes"),
  desk: photo(desk, "A woman in a pale blue shirt at her desk"),
  developers: photo(developers, "Two developers looking at code on a screen"),
  doctor: photo(doctor, "A doctor listening to a patient in a gown", 45),
  drafting: photo(drafting, "A lawyer in a striped blazer working on a laptop"),
  focus: photo(focus, "A man in a dark shirt reading closely at his laptop"),
  formal: photo(formal, "A man in a dark suit and tie sitting on a sofa"),
  handshake: photo(handshake, "Two women in blazers shaking hands"),
  home: photo(home, "A woman working on a laptop on a sofa at home"),
  judge: photo(judge, "A judge reading a document at the bench", 75),
  laptops: photo(laptops, "A woman in glasses working on a laptop at a shared table"),
  leaning: photo(leaning, "Two colleagues looking at a laptop together"),
  listening: photo(listening, "A man in glasses listening in a meeting"),
  lookout: photo(lookout, "A smiling woman looking out of a high office window"),
  meeting: photo(meeting, "Two colleagues going over papers at a meeting table"),
  office: photo(office, "Four colleagues talking around a low table in a bright office"),
  pair: photo(pair, "Two women talking over a laptop and coffee", 15),
  paralegal: photo(paralegal, "A woman with glasses and a cream jacket in front of a whiteboard"),
  partner: photo(partner, "A smiling man in a blue suit and orange tie"),
  phone: photo(phone, "A woman in a bright scarf looking at her phone"),
  plant: photo(plant, "An industrial plant with pipes and walkways"),
  plants: photo(plants, "A bearded man in a tan blazer working at a white desk"),
  portrait: photo(portrait, "A man in a patterned shirt looking at the camera"),
  red: photo(red, "A smiling man in a red shirt with his arms folded"),
  smiling: photo(smiling, "A smiling woman in a grey blazer sitting in a chair"),
  steps: photo(steps, "A man in a blue suit sitting on stone steps"),
  stone: photo(stone, "A man in glasses and a blue suit in front of a stone wall"),
  store: photo(store, "A smiling store owner in a blue apron"),
  street: photo(street, "A man in a blue suit walking down a city street"),
  thinking: photo(thinking, "A woman thinking behind her laptop"),
  three: photo(three, "Three colleagues talking at a meeting table", 40),
  towers: photo(towers, "Two office towers seen from the street"),
  turbines: photo(turbines, "A wind turbine against a dark sky"),
  typing: photo(typing, "A smiling woman in a green sweater typing on a laptop"),
  walking: photo(walking, "Three colleagues laughing as they walk down the street"),
  welcome: photo(welcome, "A man shaking hands with a smiling woman in an office", 45),
} as const;

export type PhotoName = keyof typeof GALLERY;
