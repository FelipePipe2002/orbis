// Original scenes. Keep each player's whole story on one side of the split.
import { normalizePerson } from "../../src/runtime/person.js";
import { buildPagesRequest } from "../../src/Game/AI/personChain.js";
import { buildSaidRequest } from "../../src/Game/AI/personTalk.js";

function page(id, name, date, people, settled, happens, title, body, options = {}) {
  const person = normalizePerson({ name, ready: true, people });
  const events = [{ date, hour: "in the afternoon", happens }];
  const request = buildPagesRequest(person, events, { from: date, settled, language: "English", ...options });
  return { id, request, answer: "# 1. " + title + "\n" + body, person, events };
}

function talk(id, name, date, other, said, answer, previous = []) {
  const lines = previous.map((text, index) => ({ text, me: index % 2 === 0, date }));
  const person = normalizePerson({ name, ready: true, people: [{ ...other, talk: lines }] });
  const request = buildSaidRequest(person, other.name, said, { date, language: "English" });
  return { id, request, answer, person, who: other.name };
}

// The extra context lets the tests read each answer exactly as the game would.
export function exampleScenes() {
  return [
    page("matinee", "Ruth", "1956-05-12", [{ name: "Len", is: "your uncle, the projectionist" }],
      ["The prize for guessing the murderer is a free seat next week."],
      "Len has run the last reel second. The whole audience claims the prize. A little girl spots the one person who missed the ending.",
      "Forty-Seven Detectives Claim One Seat",
      "The murderer takes his hat off to a round of applause just as Len hands you the reel in which he gets his first job. “How many saw that?” he asks. Downstairs, forty-seven people are writing the same name on the backs of their tickets. Len leans out of the little window above the stalls. “On your honour now, did anybody work it out for themselves?” A girl in the front row points to the man selling ice cream. “He was outside. Give him a go.” The man comes in backwards, lugging his box, and forty-seven people put a finger to their lips."),

    page("late-edition", "Syd", "1928-09-18", [{ name: "Flo", is: "your sister, a typesetter", hides: "She wrote the anonymous column." }],
      ["Your father reads the paper with a ruler under each line.", "The editor promised to keep the columnist anonymous."],
      "Father wants a correction to an anonymous story about him. Flo finds room for his account without identifying the writer.",
      "Father Objects to the Size of the Fish",
      "Your father lays his ruler across the offending sentence and waits for Flo to finish setting the football scores. “It took two men to land that trout.” Flo wipes her fingers on her apron. “One to pull and one to measure?” He turns the ruler over to show the little nick he made with his knife, right at the far end. You can see where he has drawn a second ruler on the table in pencil. Flo takes out the line about the small catch. “How much of the table do you want in the paper, Dad?”"),

    page("repair-ticket", "Paz", "1987-11-06", [{ name: "Silvio", is: "the tailor next door" }],
      ["Your brother promised to pay for his suit with his winnings from a dance competition.", "The roof leaked and the competition was called off."],
      "Silvio comes to collect and hears about the cancellation. He offers to take payment in lessons. Stop on his offer.",
      "A Pair of Trousers Goes for a Tango",
      "Silvio has brought a receipt already made out to your brother. When you show him the photograph of the flooded ballroom, he takes a seat and rolls up one trouser leg. “See the scuff marks on that shoe? My wife did those last night. Apparently I lead with the wrong foot.” He tries a few steps sitting down, following the pattern on the kitchen tiles. The cat gets up and moves. “Listen, would you ask your brother to come down to the shop on Sunday and teach me to tango? Two lessons and we can call it square.”",
      { last: true }),

    page("number-nine", "Nat", "1974-01-10", [{ name: "Dot", is: "the host of the local radio exchange" }],
      ["The caller corrected the lost dog's tag number from nine to six. The brass tag hangs upside down."],
      "The missing dog turns up at the radio studio. Dot uses the corrected number and an unexpected sound to help the owner recognise him.",
      "Lost Dog Takes Calls",
      "Dot gets as far as the word terrier before something under your chair puts a wet chin on your knee. She reaches across you to turn the brass disc the right way up. “Number six, if you're still listening in the laundry, we've got him.” The telephone rings and the dog lets out a long descending howl that ends exactly when Dot picks up. “Yes, that's him,” says a woman at the other end. “Could you put him on for a minute? My husband's been trying to teach him to do that in tune.” Dot lowers the microphone to the carpet."),

    page("last-stop", "Vic", "2004-03-21", [{ name: "Suki", is: "the driver on your bus route" }],
      ["Suki agreed to keep the wedding cake level on the bus.", "The cake has to reach the town hall by four."],
      "A diversion makes Suki keep her promise in an unexpected way. The passengers help the cake reach the wedding.",
      "The Wedding Gets Its Own Stop",
      "At the first diversion sign Suki pulls in and comes down the aisle to inspect the icing. The little groom has one foot over the edge. “There's a hump by the school that'll finish him,” she tells you. A man with a folded newspaper offers to take the front of the board, and two women lift the back. Suki opens both doors. “Straight through the arcade, take a left at the cobbler. I'll meet you round the bend.” At ten to four the bridal party comes out of the town hall to find a busful of people carrying a cake at shoulder height."),

    page("windfalls", "Wes", "2012-10-04",
      [{ name: "Nell", is: "your aunt, who owns the orchard" }, { name: "Stump", is: "a wild black bear", animal: true }],
      ["The old pear tree is outside the kitchen window.", "Nell counts every pear for the county fair."],
      "From the kitchen you and Nell spot Stump eating the prize fruit. Watching the bear changes Nell's entry for the fair.",
      "One Fewer Pear, One More Entry",
      "Nell joins you at the kitchen window, counts the pears and makes a small subtraction on the back of your shopping list. “I could have sworn there were twelve.” A paw comes round the trunk and she crosses out eleven. Stump settles on his rump under the tree, holds the pear between his front paws and eats from the narrow end down. “Even your uncle leaves the core,” Nell says. She takes a picture through the glass just as the bear rolls over to reach a windfall. On the fair entry form she puts a tick beside amateur photography."),

    talk("second-show", "Ruth", "1956-05-12", { name: "Len", is: "your uncle, the projectionist", feels: 86,
      voice: { way: "You make a family joke sound like a clause in a contract." } },
      "Does the ice cream man get a free seat too?",
      "Only if he names the murderer. *slides a blank ticket under the door* And if he brings me a lemon ice, I might spell it for him.",
      ["You put the last reel on second.", "Forty-seven winners. Your aunt will have to sit in the aisle."]),

    talk("the-byline", "Syd", "1928-09-18", { name: "Flo", is: "your sister, a typesetter", feels: 56,
      hides: "You wrote the unsigned fishing column. The editor agreed to keep it anonymous." },
      "Was it you who wrote that piece about Dad?",
      "Half the town heard him tell it. *picks a sliver of lead off her cuff* Which version did you get, the one with the hole in the boat?"),

    talk("the-terms", "Paz", "1987-11-06", { name: "Silvio", is: "the tailor next door", feels: 67,
      memory: [{ date: "1987-11-06", text: "I offered to take two tango lessons from her brother in payment for the suit. First one on Sunday at my shop." }] },
      "Just so I can tell him, how many lessons was it? Shall I bring a partner?",
      "Two, the first one here on Sunday. I'll bring my wife. You bring a pair of shoes you don't much care for."),

    talk("wrong-door", "Nat", "1974-01-10", { name: "Dot", is: "your co-host at the radio station", feels: 71 },
      "Was it nine or six in the end? Where do they collect him?",
      "Six. Send them to the side door by the laundry. *covers the receiver* If that phone rings once more we'll have to give him his own programme.",
      ["I've got a terrier here with a nine on his tag.", "Turn it over, Nat. The clasp is upside down."]),

    talk("broken-promise", "Vic", "2004-03-22", { name: "Suki", is: "the bus driver", feels: 44,
      voice: { way: "Direct. You give a time down to the minute." } },
      "Could you wait five minutes again tomorrow?",
      "No, Vic. Yesterday a nurse missed her connection by two minutes. Catch me at the depot at seven twelve and you can ride round with me."),

    talk("kitchen-window", "Wes", "2012-10-04", { name: "Stump", is: "a wild black bear under the pear tree", animal: true },
      "Do you plan to leave us a single pear? [I speak through the closed kitchen window.]",
      "*lifts his muzzle, sniffs twice and noses a fallen pear out of the grass*"),

    talk("tea-towel", "Alix", "2019-03-12", { name: "Buckle", is: "your terrier", animal: true },
      "[I hold out my hand.] Give that tea towel back.",
      "*drops the towel on your toes and pounces on a loose corner*"),

    // The survey camp and its cast appear only in validation.
    page("val-field-book", "Asha", "1962-02-13", [{ name: "Jo", is: "the surveyor at your camp" }],
      ["A red circle in the field book means a well has gone dry.", "Jo trained the last survey crew."],
      "A newly dug well has a red circle beside it in the old survey. Jo finds a discrepancy in the map. End before the player decides where to go.",
      "The Well Walks Half a Mile",
      "Jo hauls up a brimming bucket and sets it squarely on the red circle in your field book. “Somebody ought to tell the water.” She measures the road on the map with a length of cotton, then stretches it from the bend to the mark for the well. Her thumb comes down half a mile short. “We used to reckon from the old bridge. They've put the new one in upstream.” She knots the cotton at the bend and hands you both ends. “Which way do we take the crew tomorrow morning, back along the road or up to the bridge?”",
      { last: true }),

    page("val-register", "Asha", "1962-02-14", [{ name: "Idris", is: "the camp cook" }],
      ["Only six people sleep at the survey camp.", "Idris orders bread for seven."],
      "Idris accounts for the extra ration. A regular visitor gets his breakfast in exchange for helping the survey team.",
      "The Seventh Man Eats on Wheels",
      "Every plate on the trestle has a roll on it, and Idris still has one tucked under his arm in a paper bag. “You can stop counting now,” he tells you. A bicycle bell rings twice outside the tent. The postman brakes with one foot in the sand and fishes a little folded square from inside his hat. “Two new tracks beyond the quarry. The lower one goes all the way to the river.” Idris trades the bag for the sketch and pins it to your map with a fork."),

    talk("val-compass", "Asha", "1962-02-14", { name: "Jo", is: "the surveyor", feels: 65,
      memory: [{ date: "1962-02-13", text: "We agreed to meet at the new bridge at five. The old bridge has gone." }] },
      "Where did we decide to meet? Can I bring the junior crew?",
      "New bridge at five. Bring both of them, please. I need somebody at each end of the tape while I mind the traffic."),

    talk("val-pack-saddle", "Asha", "1962-02-14", { name: "Slate", is: "the survey camp's pack mule", animal: true },
      "Which track should we take? [I lift the saddle off your back.]",
      "*shakes out his coat, folds his knees and rolls in the sand*"),
  ];
}

export function examples() {
  return exampleScenes().map(({ id, request, answer }) => ({ id, request, answer }));
}
