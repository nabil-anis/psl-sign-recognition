# Presentation script: PSL sign recognition

Deck: 25 slides, about 12 minutes plus questions. Each slide's full speaker notes are also in the deck.
**[You]** marks the introduction. **A** and **B** mark a suggested split between the two presenters, so swap them as you like.
The bold line on each slide is the one to say; the rest is there in case you want to say more.

---

## Before you start (slide 1, QR)

Put this slide up while people sit down.

**[You]** "Assalam-o-alaikum, everyone. Before we start, please scan this code. It opens our website, which runs both of our models in your browser. Nothing you film is uploaded. You can try it while we talk."

- "Test set" shows photos of people the models never saw. "Camera" lets you sign a letter yourself.
- Wait 20–30 seconds, then move on.

## Introduction (slides 2–5) · about 2 min

**2 · Cover. [You]** "**Our project compares two ways to build an image classifier for ten letters of Pakistan Sign Language: Google's no-code Teachable Machine, and a custom MobileNetV2 that we trained with transfer learning.**" Then introduce yourselves, the course (Machine Learning, 6th semester) and Dr. Munaf as supervisor.

**3 · Outline.** "The talk follows the eight chapters of our report." Don't read the grid out.

**4 · Problem. A** "**The same letter looks different depending on who signs it, the light, the angle and the camera.** So we asked: on signers the models have never seen, which approach does better?" The trap: each model needs its own preprocessing and label order, or it shows the wrong letter.

**5 · Aims and scope. A** "**Ten static letters, two models, one fair test.** This is not a translator: no sentences, no moving signs."

## Literature (slide 6) · 30 s

**A** "**Four ideas we built on:** CNNs learn edges and then shapes; transfer learning reuses ImageNet features on a small dataset; MobileNetV2 is an efficient CNN; Teachable Machine is the no-code tool. **The gap is a fair comparison on unseen signers.**"

## Methodology (slides 7–9) · about 2 min

**7 · Dataset. A** "**811 photos from 82 people, from the public UAlpha40 dataset.** The classes are balanced, between 78 and 82 images each."

**8 · Split. B. This is the key slide, so slow down.** "**Every person sits in exactly one set:** 57 people for training, 12 for validation, and 13 for testing, which is 124 images." "If a signer is in both training and test, the model can learn their hand or sleeve instead of the sign. **A random split gave MobileNetV2 91%, but that number is too optimistic, so we don't use it.**"

**9 · Preprocessing. B** "**Same images for both models, but each gets its own recipe.** Teachable Machine scales pixels to −1 to 1. MobileNetV2 takes raw 0–255 because its scaling is built in. We saved every prediction, so all our numbers can be checked."

## Requirements and design (slides 10–13) · about 2 min

**10 · SRS. B** "**Eight functional requirements:** show both models, take uploads and the camera, use the right preprocessing, show scores, give clear errors, and clear old results." The non-functional ones include privacy: frames stay in the browser.

**11 · Architecture. B** "**Seven steps from a hand to a letter.** Everything runs in the browser with TensorFlow.js, with no server and no upload."

**12 · Model design. B** "**MobileNetV2 base, frozen, then pooling, dropout 0.3 and a ten-way softmax: 2.27 million parameters, 9.27 MB.** Teachable Machine is 2.34 MB, four times smaller, and needs no code."

**13 · Training. B** "**Validation accuracy reached 93.2% at epoch 20, and the two lines stay close, so the model isn't overfitting much.** These are validation numbers, not test numbers."

## Implementation (slides 14–16) · about 2 min. Optional live demo

**14 · Website. A** "**This is the site you scanned.** It's static, on Vercel, both models run on your device, and it works offline after the first visit."

**15 · Demo. A** "**Pick a test photo and both models answer side by side.** The score is how sure the model is, not proof that it's right."

**16 · Camera. A** "**The camera is harder than the test set.** We find the hand with MediaPipe, crop it like the dataset, and average the scores over about a third of a second. A card says 'Uncertain' until a letter passes 50%." This screenshot uses our simulated camera.

> **Live demo (optional, 1 min):** switch to the browser, open Camera, sign one letter you're confident in (Bay or Pay work well) and one that gets confused (Alif or Seen). If it gets one wrong, say: "That's exactly the closed-fist confusion you'll see in the results."

## Testing and results (slides 17–22) · about 3 min

**17 · Testing. B** "**We tested three things separately:** the models on 124 unseen-signer images, the website functions TC-01 to TC-10 (14 automated checks pass, using a simulated camera), and the live camera, which we report separately."

**18 · Accuracy. B** "**Teachable Machine 103 out of 124, which is 83.06%. MobileNetV2 106 out of 124, which is 85.48%. That's 2.42 points ahead, and MobileNetV2 is also ahead on macro F1.**" Be ready to explain the footnote, because people will notice that the website shows a tie (see Q&A below).

**19 · Recall per letter. A** "**Different blind spots.** MobileNetV2 gets Bay, Dal, Pay and Ray perfect; Teachable Machine gets only 54% of Ray. **Both struggle with Alif, Seen and Taay**, which are closed-fist shapes that differ by a thumb."

**20 · Confusion matrices. A** "**Teachable Machine reads 3 Bay as Alif. MobileNetV2 reads 5 Alif and 4 Seen as Taay**, so it over-predicts Taay."

**21 · McNemar. B** "**Is the gap real? 93 images both got right and 8 both got wrong. Only 13 vs 10 split them, and the exact McNemar test gives p = 0.68, which is not significant.** 124 images are not enough to separate the two models."

**22 · Performance. B** "**MobileNetV2 is faster (64 vs 114 ms on a T4 GPU), and Teachable Machine is four times smaller.** Those are lab timings, not browser timings."

## Discussion and close (slides 23–25) · about 1.5 min

**23 · Discussion. A** "**MobileNetV2 is slightly better, but not significantly. The split mattered more than the model: 91% on a random split, 85% on unseen people.** And test accuracy isn't webcam accuracy."

**24 · Limits. A** "Ten static letters, single images, a small test set, and webcam conditions that differ from the dataset. **Next: more signers and cameras, more letters, and a separate webcam test set.**"

**25 · Conclusion. [You] or A** "**MobileNetV2 85.48% against Teachable Machine 83.06%, on people the models had never seen. Slightly better, not significantly.** Thank you. The QR code is here again, and we're happy to take questions."

---

## Likely questions

**"Why does the website say both models tie at 106/124?"**
"Our archive has two evaluations. The primary one, in the report, is 83.06% against 85.48%. A second record from restored model files gives both 106/124. We report it separately because we couldn't prove that its Teachable Machine file is the same group-trained model. The website runs those restored files, which is why it shows a tie."

**"Why is the confidence sometimes low when the answer is right, or high when it's wrong?"**
"On the models the website runs: confidence is the softmax score: how sure the model is, not a guarantee. Teachable Machine is over-confident: its average confidence is about 90% and 5 of its wrong answers were above 80%. MobileNetV2 is under-confident: its average is about 78%, and it had no wrong answers above 80%. So a MobileNetV2 score is more cautious, and its log-loss and Brier score are better (0.41 vs 0.57, and 0.18 vs 0.21)." Details are in `validation/CONFIDENCE.md`.

**"Why is it worse on the webcam?"**
"The webcam frame has a different background, light, distance and hand size from the dataset photos. That's why we crop to the hand, and why we report live results separately from test accuracy."

**"Why not train longer or fine-tune the base?"**
"Validation accuracy had levelled off by epoch 20 and the loss bottomed out at epoch 19. Fine-tuning the base on 569 images would risk overfitting. It's on our list, but it needs a bigger, signer-independent dataset first."

**"Why McNemar and not just compare accuracy?"**
"Both models saw the same images, so the results are paired. McNemar only looks at the images where they disagree (13 vs 10), which is the right test for paired classifiers."

**"Which one would you use?"**
"For accuracy and speed, MobileNetV2. For the smallest download, or if you can't code, Teachable Machine. On our test the accuracy difference isn't significant."
