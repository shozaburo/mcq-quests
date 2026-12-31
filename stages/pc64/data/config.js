/* PCスキル64 の実践報告設定。
   practiceReportEnabled を true にすると、実践報告の入口を出せる。
   いまはエージェント編64だけ公開するため false。 */
window.MCQ_CONFIG = {
  goalId: "pc64",
  goalName: "PCスキル64",
  evidenceUpload: true,
  questApiUrl: "https://script.google.com/macros/s/AKfycbzIpwPd49mlcRpuPa43fdg9P4n8mN2wEXFy2IcbrM87r5E90VjTHg1nhzVHn2b2Wxro/exec",
  reportFormUrl: "",
  practiceReportEnabled: false,
  practiceAiCheck: true,
  practiceCheckUrl: "../../api/practice-check.php"
};
