import uvicorn
import os
import sys
import threading
import queue
import tkinter as tk
from tkinter import scrolledtext
from PIL import Image, ImageDraw
import pystray
from pystray import MenuItem as item
import webbrowser
import io

# Import the FastAPI app
from app.main import app

# --- Configuration ---
PORT = 8001
HOST = "127.0.0.1"
APP_URL = f"http://{HOST}:{PORT}"

# Thread-safe queue for logs
log_queue = queue.Queue()

class QueueStream:
    """Redirect stdout/stderr to a queue"""
    def write(self, msg):
        log_queue.put(msg)
        # Safely write to original stdout only if it exists (not None)
        if sys.__stdout__ is not None:
            try:
                sys.__stdout__.write(msg)
            except Exception:
                pass

    def flush(self):
        if sys.__stdout__ is not None:
            try:
                sys.__stdout__.flush()
            except Exception:
                pass

# Redirect output
sys.stdout = QueueStream()
sys.stderr = QueueStream()

def setup_file_logging():
    """Setup logging to a file in APPDATA for debugging packaged app"""
    try:
        app_data = os.getenv("APPDATA")
        log_dir = os.path.join(app_data, "AutoDocAI")
        if not os.path.exists(log_dir):
            os.makedirs(log_dir)
        log_file = os.path.join(log_dir, "debug_startup.log")
        
        # Simple file logger
        def file_logger(msg):
            with open(log_file, "a", encoding="utf-8") as f:
                import datetime
                timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                f.write(f"[{timestamp}] {msg}\n")
        
        # Monkey patch QueueStream to also write to file
        original_write = QueueStream.write
        def new_write(self, msg):
            original_write(self, msg)
            try:
               if msg.strip(): # Only log non-empty lines
                   file_logger(msg)
            except:
                pass
        QueueStream.write = new_write
        
        print(f"--- STARTUP LOGGING INITIALIZED at {log_file} ---")
        print(f"Python: {sys.version}")
        print(f"Executable: {sys.executable}")
        
    except Exception as e:
        pass

setup_file_logging()

def create_image():
    """Create a simple icon image"""
    # Generate a blue icon with 'AD' text if file not found
    width = 64
    height = 64
    color1 = "#2563eb" # Blue-600
    color2 = "#ffffff"
    
    image = Image.new('RGB', (width, height), color1)
    dc = ImageDraw.Draw(image)
    dc.rectangle((16, 16, 48, 48), fill=color2)
    return image

try:
    print("Initializing Icon Image...")
    icon_image = create_image()
    print("Icon Image created successfully.")
except Exception as e:
    print(f"CRITICAL ERROR creating icon: {e}")
    # Fallback to avoid crash?
    icon_image = None


class LogWindow:
    def __init__(self, root, on_hide):
        self.root = root
        self.root.title("AutoDoc AI - 服务日志")
        self.root.geometry("800x600")
        self.root.protocol("WM_DELETE_WINDOW", on_hide)
        
        # Log Text Area
        self.text_area = scrolledtext.ScrolledText(root, state='disabled', font=("Consolas", 10))
        self.text_area.pack(expand=True, fill='both')
        self.text_area.tag_config("info", foreground="black")
        
        # Poll queue
        self.root.after(100, self.poll_log_queue)
        
    def poll_log_queue(self):
        while not log_queue.empty():
            try:
                msg = log_queue.get_nowait()
                self.append_log(msg)
            except queue.Empty:
                break
        self.root.after(100, self.poll_log_queue)
        
    def append_log(self, msg):
        self.text_area.configure(state='normal')
        self.text_area.insert(tk.END, msg)
        self.text_area.see(tk.END)
        self.text_area.configure(state='disabled')

class AppController:
    def __init__(self):
        self.server_thread = None
        self.root = None
        self.window = None
        self.icon = None
        self.should_exit = False

    def start_server(self):
        """Run Uvicorn in a separate thread"""
        def run():
            try:
                # log_config=None prevents "Unable to configure formatter 'default'" in PyInstaller
                uvicorn.run(
                    app, 
                    host=HOST, 
                    port=PORT, 
                    log_level="info",
                    log_config=None  # Disable default logging config for PyInstaller compatibility
                )
            except Exception as e:
                print(f"Server Error: {e}")

        self.server_thread = threading.Thread(target=run, daemon=True)
        self.server_thread.start()

    def show_window(self):
        if self.root:
            self.root.deiconify()
            self.root.lift()
        else:
            # Create window if not exists (should run in main thread loop)
            pass 

    def hide_window(self):
        if self.root:
            self.root.withdraw()

    def open_browser(self):
        webbrowser.open(APP_URL)

    def on_exit(self, icon, item):
        print("正在保存用户数据并关闭服务...")
        self.should_exit = True
        
        # Stop the system tray icon
        icon.stop()
        
        # Close tkinter window
        if self.root:
            try:
                self.root.quit()
                self.root.destroy()
            except Exception:
                pass
        
        print("AutoDoc AI 已安全退出。")
        # Sys exit to kill daemon threads (server is daemon, will auto-terminate)
        os._exit(0)  # Force exit to kill all threads

    def run(self):
        # 1. Start Server
        self.start_server()
        
        # 2. Setup Tkinter (Must be main thread)
        self.root = tk.Tk()
        self.root.withdraw() # Start hidden
        self.window = LogWindow(self.root, self.hide_window)
        
        # 3. Setup System Tray
        menu = (
            item('打开浏览器', self.open_browser, default=True),
            item('查看日志', self.show_window),
            item('退出', self.on_exit)
        )
        self.icon = pystray.Icon("AutoDocAI", icon_image, "AutoDoc AI", menu)
        
        # Run Tray in a separate thread?
        # pystray.Icon.run() creates a loop. Tkinter has a loop (mainloop).
        # They conflict if on same thread.
        # Solution: Run Tray in a thread (if platform supports) OR run pystray setup parameter.
        # Windows: pystray needs to be main thread? No, Tkinter usually needs main thread.
        # Let's run pystray in a separate thread.
        
        try:
            tray_thread = threading.Thread(target=self.icon.run, daemon=True)
            tray_thread.start()
            print("pystray thread started.")
        except Exception as e:
            print(f"CRITICAL ERROR starting tray icon: {e}")
        
        print(f"System Tray started. Service running at {APP_URL}")
        webbrowser.open(APP_URL)
        
        # Tkinter Main Loop
        try:
            self.root.mainloop()
        except KeyboardInterrupt:
            pass

import socket

def is_port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(('127.0.0.1', port)) == 0

if __name__ == '__main__':
    # Single Instance Check
    if is_port_in_use(PORT):
        print(f"Port {PORT} is already in use. Application is likely running.")
        # Open browser to existing instance
        webbrowser.open(APP_URL)
        # Exit this new instance
        sys.exit(0)

    controller = AppController()
    controller.run()
