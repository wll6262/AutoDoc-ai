import requests
import time
import json
import os

BASE_URL = "http://127.0.0.1:8080/api"
TEMPLATE_PATH = r"d:\antigravity-all\AutoDoc-AI\test-template.zip"

def test_full_flow():
    print(">>> Step 1: Uploading Template...")
    if not os.path.exists(TEMPLATE_PATH):
        print(f"Error: Template file not found at {TEMPLATE_PATH}")
        return

    files = {'template_package': open(TEMPLATE_PATH, 'rb')}
    try:
        res = requests.post(f"{BASE_URL}/templates/upload", files=files)
        res.raise_for_status()
        options = res.json()
        print("Upload Success!")
        print(f"Detected Phases: {[p['name'] for p in options['phases']]}")
    except Exception as e:
        print(f"Upload failed: {e}")
        if 'res' in locals(): print(res.text)
        return

    phases = options['phases']
    
    print("\n>>> Step 2: Testing Intelligent Scheduling...")
    start_date = "2025-01-01"
    end_date = "2025-01-30"
    
    schedule_payload = {
        "phase_names": [p['name'] for p in phases],
        "start_date": start_date,
        "end_date": end_date
    }
    
    try:
        res = requests.post(f"{BASE_URL}/scheduler/propose", json=schedule_payload)
        res.raise_for_status()
        schedule_data = res.json()
        print("Scheduling Success!")
        for s in schedule_data['schedules']:
            print(f"  {s['name']}: {s['start_date']} -> {s['end_date']} ({s['days']} days)")
    except Exception as e:
        print(f"Scheduling failed: {e}")
        return

    print("\n>>> Step 3: Starting Generation Task...")
    # Construct generation payload
    # Map schedule back to phases
    schedule_map = {s['name']: s for s in schedule_data['schedules']}
    final_phases = []
    for p in phases:
        sched = schedule_map.get(p['name'])
        final_phases.append({
            "name": p['name'],
            "files": p['files'], # string list
            "start_date": sched['start_date'] if sched else start_date,
            "end_date": sched['end_date'] if sched else end_date
        })

    gen_payload = {
        "project_id": 999, # Dummy
        "template_id": 1,  # Dummy
        "phases": final_phases,
        "style_mapping": {"h1": "Heading 1"}
    }
    
    try:
        res = requests.post(f"{BASE_URL}/generate", json=gen_payload)
        res.raise_for_status()
        task_data = res.json()
        task_id = task_data['task_id']
        print(f"Generation Started! Task ID: {task_id}")
    
        # Save Task ID for browser test
        with open(r"d:\antigravity-all\AutoDoc-AI\task_id.json", "w") as f:
            json.dump({"task_id": task_id}, f)

    except Exception as e:
        print(f"Generation start failed: {e}")
        if 'res' in locals(): print(res.text)
        return

    print("\n>>> Step 4: Polling Status (Real-time Logs)...")
    print(f"You can now also verify this in the browser by setting localStorage.setItem('active_task_id', '{task_id}')")
    
    for _ in range(10): # Poll for 20 seconds
        try:
            res = requests.get(f"{BASE_URL}/generate/status/{task_id}")
            res.raise_for_status()
            status_data = res.json()
            print(f"Status: {status_data['status']} | Progress: {status_data['progress']}%")
            if status_data.get('logs'):
                print(f"Latest Log: {status_data['logs'][-1]['message']}")
            
            if status_data['status'] in ['completed', 'failed']:
                break
        except Exception as e:
            print(f"Polling failed: {e}")
        
        time.sleep(2)

    print("\n>>> Test Complete.")

if __name__ == "__main__":
    test_full_flow()
