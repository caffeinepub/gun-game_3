import Array "mo:core/Array";
import Order "mo:core/Order";

actor {
  type ScoreEntry = {
    playerName : Text;
    score : Nat;
  };

  module ScoreEntry {
    public func compareByScoreDesc(a : ScoreEntry, b : ScoreEntry) : Order.Order {
      Nat.compare(b.score, a.score);
    };
  };

  var scores : [ScoreEntry] = [];

  public shared ({ caller }) func submitScore(playerName : Text, score : Nat) : async () {
    let newEntry : ScoreEntry = {
      playerName;
      score;
    };
    scores := scores.concat([newEntry]);
  };

  public query ({ caller }) func getTopScores() : async [ScoreEntry] {
    scores.sort(ScoreEntry.compareByScoreDesc).sliceToArray(0, if (scores.size() < 10) { scores.size() } else { 10 });
  };
};
