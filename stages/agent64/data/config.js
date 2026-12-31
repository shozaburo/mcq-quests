/* エージェント編64 の実践報告設定。保存先は既存コースと同じ questApiUrl。
   practiceAiCheck を false にすると、画像を残す従来の提出待ちに戻る。 */
window.MCQ_CONFIG = {
  goalId: "agent64",
  goalName: "エージェント編64",
  evidenceUpload: true,
  questApiUrl: "https://script.google.com/macros/s/AKfycbzIpwPd49mlcRpuPa43fdg9P4n8mN2wEXFy2IcbrM87r5E90VjTHg1nhzVHn2b2Wxro/exec",
  reportFormUrl: "",
  practiceReportEnabled: true,
  practiceAiCheck: true,
  practiceCheckUrl: "../../api/practice-check.php"
};
