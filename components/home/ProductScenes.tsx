"use client";

import { SCENES } from "./scenes";
import { Scenes } from "./Tiles";

const TEXT = [
  { title: "Answers with sources", text: "Open the page behind an answer and see the passage marked." },
  { title: "Your playbook", text: "Terms outside your firm’s standards are flagged, with an edit to accept or reject." },
  { title: "Review tables", text: "Ask one question of every file and open the quote behind each cell." },
];
const TILES = TEXT.map((t, i) => ({ ...SCENES[i], ...t }));

export const ProductScenes = () => <Scenes tiles={TILES} />;
