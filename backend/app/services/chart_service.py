import subprocess
import os
from pathlib import Path
import uuid
import logging

logger = logging.getLogger(__name__)

class ChartService:
    def __init__(self, upload_dir="uploads/charts"):
        self.upload_dir = Path(upload_dir)
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        # Ensure path is absolute for safer subprocess usage
        self.upload_dir = self.upload_dir.resolve()

    def render_mermaid(self, mermaid_code: str) -> Path:
        """
        Renders mermaid code to a PNG image using npx @mermaid-js/mermaid-cli
        Returns the absolute path to the generated image.
        """
        filename = f"{uuid.uuid4()}"
        input_path = self.upload_dir / f"{filename}.mmd"
        output_path = self.upload_dir / f"{filename}.png"
        
        # Write mermaid code to temp file
        with open(input_path, "w", encoding="utf-8") as f:
            f.write(mermaid_code)
            
        try:
            logger.info(f"Rendering Mermaid chart to {output_path}...")
            # Command to run mermaid-cli
            # -y: yes to prompts (for install)
            # Use mmdc directly from package to be explicit
            cmd = f'npx -y -p @mermaid-js/mermaid-cli mmdc -i "{input_path}" -o "{output_path}" -b white'
            
            # Execute command
            # shell=True is required on Windows to find npx
            result = subprocess.run(
                cmd, 
                shell=True, 
                stdout=subprocess.PIPE, 
                stderr=subprocess.PIPE,
                text=True
            )
            
            if result.returncode != 0:
                logger.error(f"Mermaid CLI stderr: {result.stderr}")
                logger.error(f"Mermaid CLI stdout: {result.stdout}")
                raise Exception(f"Mermaid rendering failed: {result.stderr}")
                
            if not output_path.exists():
                 raise Exception("Mermaid CLI finished but output file was not created.")
                 
            logger.info(f"Chart generated successfully: {output_path}")
            return output_path
            
        finally:
            # Cleanup input file
            if input_path.exists():
                try:
                    input_path.unlink()
                except Exception:
                    pass

    def render_echarts(self, options_json: str) -> Path:
        """
        Renders an ECharts JSON option to a PNG image using npx capture-website-cli
        """
        filename = f"{uuid.uuid4()}"
        html_path = self.upload_dir / f"{filename}.html"
        output_path = self.upload_dir / f"{filename}.png"
        
        # Create HTML with injected options
        # Use simple CDN for Echats
        html_content = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
    <style>
        body, html {{ margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }}
        #main {{ width: 800px; height: 600px; }}
    </style>
</head>
<body>
    <div id="main"></div>
    <script>
        var chartDom = document.getElementById('main');
        var myChart = echarts.init(chartDom);
        var option = {options_json};
        option.animation = false; // Disable animation for snapshot
        myChart.setOption(option);
    </script>
</body>
</html>
        """
        
        with open(html_path, "w", encoding="utf-8") as f:
            f.write(html_content)
            
        try:
            logger.info(f"Rendering ECharts to {output_path}...")
            # Command to capture screenshot
            # capture-website-cli <url> --output <file> --width <w> --height <h>
            # Ensure we use absolute path for file URL
            # Note: windows path separation might be an issue for URL, replace backslash
            file_url_path = str(html_path).replace(os.sep, '/')
            if not file_url_path.startswith('/'):
                 # On windows, a drive letter like D:/... needs to be /D:/... for file URL? 
                 # Actually file:///D:/ usually works.
                 pass
            file_url = f"file:///{file_url_path}"
            
            # -y flag for npx is crucial
            cmd = f'npx -y capture-website-cli "{file_url}" --output "{output_path}" --width 800 --height 600'
            
            result = subprocess.run(
                cmd, 
                shell=True, 
                stdout=subprocess.PIPE, 
                stderr=subprocess.PIPE,
                text=True
            )
            
            if result.returncode != 0:
                logger.error(f"Capture CLI stderr: {result.stderr}")
                # Fallback logging
                print(f"Capture CLI stderr: {result.stderr}")
                raise Exception(f"ECharts rendering failed: {result.stderr}")
                
            if not output_path.exists():
                 raise Exception("Capture CLI finished but output file was not created.")
                 
            return output_path
            
        finally:
            if html_path.exists():
                try:
                    html_path.unlink()
                except:
                    pass

# Singleton instance
chart_service = ChartService()
