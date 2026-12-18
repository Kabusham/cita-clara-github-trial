// Fixed local audio signal only, no applicant data or remote communications.
import {execFile} from "node:child_process";
export function notifyDesktop(snapshot){
  if(!(snapshot?.status==="POSSIBLE_SLOTS"&&snapshot.slots?.length)&&!(snapshot?.feedKind==="THIRD_PARTY_REPORTS"&&snapshot.lastResult==="NEW_REPORT"&&snapshot.detection?.availabilityVerified===false))return Promise.resolve(false);
  if(process.platform!=="win32"){
    // Terminal bell is best-effort; the report remains visible in the dashboard.
    process.stdout.write("\x07");return Promise.resolve(false);
  }
  return new Promise(resolve=>{
    // No data from website or applicant interpolated into the command.
    execFile("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::Beep(880,350); [Console]::Beep(1040,350); [Console]::Beep(880,350)"],{timeout:8000,windowsHide:true},error=>resolve(!error));
  });
}
