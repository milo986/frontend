import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environment/environment';

@Injectable({
  providedIn: 'root'
})
export class N8nService {
  private readonly apiUrl = `${environment.backendUrl}/api/rpa`;

  constructor(private http: HttpClient) {}

  /**
   * Envía el JSON del formulario al backend para procesarlo en n8n
   * @param payload - JSON con la configuración del flujo RPA
   */
  deployWorkflow(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/deploy-workflow`, payload);
  }
}
