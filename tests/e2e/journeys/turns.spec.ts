import { expect, test } from "@playwright/test";
import { button, PHOTO, photos, question } from "../support/composer";
import { resetMock } from "../support/mock";
import { boardMic, composer, fakeMicrophone, openHome } from "../support/voice";
import { boardReady } from "../support/whiteboard";
import { reading, SUMMARY } from "../support/work";
import { expectAnswered, onEachDevice } from "./student";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const SPOKEN = "water enters here";

onEachDevice((studentOn) => {
  test("type only, C-7: the request is the one from before the inputs", async ({ page }) => {
    await openHome(page);
    await question(page).fill("Why does pressure fall?");
    const request = await studentOn(page).send();
    expect(request).toMatchObject({ question: "Why does pressure fall?", attachments: [] });
    expect(request).not.toHaveProperty("work");
    await expectAnswered(page);
  });

  test("photo only", async ({ page }) => {
    await openHome(page);
    await photos(page).setInputFiles(PHOTO);
    await expect(composer(page).getByAltText("fly.png")).toBeVisible();
    const request = await studentOn(page).send();
    expect(request).toMatchObject({ question: "", attachments: [{ name: "fly.png", mime: "image/png" }] });
    expect(request).not.toHaveProperty("work");
    await expectAnswered(page);
  });

  test("sketch only, then a typed follow-up in the same chat", async ({ page }) => {
    await openHome(page);
    const student = studentOn(page);
    await student.sketch();
    const first = await student.send();
    expect(first).toMatchObject({ question: "", work: { sketch: {}, ink: [{ kind: "ink" }], speech: [] } });
    await expectAnswered(page);
    await expect(reading(page).getByText(SUMMARY)).toBeVisible();

    await question(page).fill("So it falls?");
    const second = await student.send();
    expect(second).toMatchObject({ chat_id: first.chat_id, question: "So it falls?" });
    expect(second).not.toHaveProperty("work");
    await expectAnswered(page, 2);
  });

  test("speech only", async ({ page }) => {
    await openHome(page, [SPOKEN]);
    const student = studentOn(page);
    await student.speak(SPOKEN);
    expect(await student.send()).toMatchObject({ question: SPOKEN, work: { sketch: null, ink: [], speech: [{ text: SPOKEN }] } });
    await expectAnswered(page);
  });

  test("sketch and speech together, on one clock", async ({ page }) => {
    await openHome(page, [SPOKEN]);
    const student = studentOn(page);
    await student.openBoard();
    await student.talk(boardMic(page));
    await student.stroke();
    await student.done();
    await expect(question(page)).toHaveValue(SPOKEN, { timeout: 10_000 });
    const { question: text, work } = await student.send();
    expect(text).toBe(SPOKEN);
    expect(work).toMatchObject({ sketch: {}, ink: [{ kind: "ink" }], speech: [{ text: SPOKEN }] });
    await expectAnswered(page);
  });

  test("Continue sketch carries the drawing into the next turn", async ({ page }) => {
    await openHome(page);
    const student = studentOn(page);
    await student.sketch();
    await student.send();
    await expectAnswered(page);
    await student.press(button(page, "Continue sketch"));
    await boardReady(page);
    await student.stroke(0.7);
    await student.done();
    expect((await student.send()).work?.ink).toMatchObject([{ carried: true, t0: 0, t1: 0 }, { carried: false }]);
    await expectAnswered(page, 2);
  });
});
